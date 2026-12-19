<?php

namespace App\Infrastructure\Persistence;

use PDO;
use PDOException;
use RuntimeException;
use Throwable;

class Migrator
{
    private const DEFAULT_SUPERADMIN_USERNAME = 'superadmin';
    private const DEFAULT_SUPERADMIN_PASSWORD_HASH = '$2y$12$AYY9IJrUWVcLQm8oUriCI.MN2PA1z1YvZZ1R1HKaEXhUnKK8xzNJK';

    public static function getMigrationsDir(): string
    {
        return dirname(__DIR__, 3) . '/migrations';
    }

    /**
     * Runs pending migrations once per database, protected by a database advisory lock.
     * Safe to call from both web requests and the CLI.
     */
    public static function ensureUpToDate(): array
    {
        return self::runPending(false);
    }

    public static function runPending(bool $verbose = false): array
    {
        $files = glob(self::getMigrationsDir() . '/*.sql') ?: [];
        sort($files);
        $fileNames = array_map('basename', $files);

        $db = Database::getConnection();
        $applied = self::fetchAppliedMigrations($db);

        // Fast path: only one lightweight query when everything is already applied.
        if ($applied !== null && empty(array_diff($fileNames, $applied))) {
            if ($verbose) {
                echo "No pending migrations to run.\n";
            }
            return [];
        }

        $lockName = self::getLockName();
        $locked = false;

        try {
            $lockStmt = $db->prepare("SELECT GET_LOCK(?, 15)");
            $lockStmt->execute([$lockName]);
            $locked = (int)$lockStmt->fetchColumn() === 1;
            if (!$locked) {
                throw new RuntimeException('No se pudo adquirir el bloqueo para ejecutar migraciones');
            }

            self::ensureMigrationsTable($db);
            $applied = self::fetchAppliedMigrations($db) ?? [];
            $executed = [];

            foreach ($files as $file) {
                $name = basename($file);
                if (in_array($name, $applied, true)) {
                    continue;
                }

                if ($verbose) {
                    echo "Running migration: {$name} ... ";
                }

                try {
                    self::executeMigration($db, $file, $name);
                    $stmt = $db->prepare("INSERT INTO migrations (migration_name) VALUES (?)");
                    $stmt->execute([$name]);
                } catch (Throwable $e) {
                    throw new RuntimeException(
                        "Migration {$name} failed: {$e->getMessage()}",
                        (int)$e->getCode(),
                        $e
                    );
                }

                if ($verbose) {
                    echo "SUCCESS\n";
                }
                $executed[] = $name;
            }

            if ($verbose) {
                if (empty($executed)) {
                    echo "No pending migrations to run.\n";
                } else {
                    echo "All migrations completed successfully.\n";
                }
            }

            return $executed;
        } finally {
            if ($locked) {
                try {
                    $release = $db->prepare("SELECT RELEASE_LOCK(?)");
                    $release->execute([$lockName]);
                } catch (Throwable $e) {
                    error_log('Could not release migration lock: ' . $e->getMessage());
                }
            }
        }
    }

    private static function getLockName(): string
    {
        $dbName = getenv('DB_NAME') ?: ($_ENV['DB_NAME'] ?? 'marisqueria');
        return 'marisqueria_migrations_' . substr(md5((string)$dbName), 0, 20);
    }

    private static function ensureMigrationsTable(PDO $db): void
    {
        $db->exec("CREATE TABLE IF NOT EXISTS migrations (
            id INT AUTO_INCREMENT PRIMARY KEY,
            migration_name VARCHAR(255) NOT NULL UNIQUE,
            executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )");
    }

    private static function fetchAppliedMigrations(PDO $db): ?array
    {
        try {
            return $db->query("SELECT migration_name FROM migrations")->fetchAll(PDO::FETCH_COLUMN);
        } catch (PDOException $e) {
            if (self::isMissingTable($e)) {
                return null;
            }
            throw $e;
        }
    }

    private static function isMissingTable(PDOException $e): bool
    {
        $code = (string)$e->getCode();
        $message = strtolower($e->getMessage());
        return $code === '42S02'
            || str_contains($message, "doesn't exist")
            || str_contains($message, 'no such table');
    }

    private static function executeMigration(PDO $db, string $file, string $name): void
    {
        switch ($name) {
            case '003_add_branches_and_user_branch.sql':
                self::runMigration003($db);
                break;
            case '004_table_positions.sql':
                self::runMigration004($db);
                break;
            case '005_inventory_module.sql':
                self::runMigration005($db);
                break;
            case '009_add_is_daily_to_products.sql':
                self::runMigration009($db);
                break;
            case '010_order_cancellation_and_tracking.sql':
                self::runMigration010($db);
                break;
            case '013_schema_consistency.sql':
                self::runMigration013($db);
                break;
            case '014_superadmin_role.sql':
                self::runMigration014($db);
                break;
            default:
                self::runSqlFile($db, $file);
                break;
        }
    }

    private static function runSqlFile(PDO $db, string $file): void
    {
        $sql = file_get_contents($file);
        if ($sql === false) {
            throw new RuntimeException('No se pudo leer la migración: ' . basename($file));
        }

        $sql = preg_replace('/^\s*--.*$/m', '', $sql);
        $statements = array_filter(array_map('trim', explode(';', $sql)), static fn($statement) => $statement !== '');
        foreach ($statements as $statement) {
            $db->exec($statement);
        }
    }

    private static function runMigration003(PDO $db): void
    {
        $db->exec("CREATE TABLE IF NOT EXISTS branches (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(150) NOT NULL,
            address VARCHAR(255) DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )");

        self::ensureColumn($db, 'users', 'branch_id', 'INT NULL');

        $stmt = $db->query("SELECT column_type FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'");
        $columnType = (string)$stmt->fetchColumn();
        if (stripos($columnType, 'empleado') === false) {
            $db->exec("ALTER TABLE users MODIFY COLUMN role ENUM('admin','empleado','cajero','mesero','cocina') NOT NULL DEFAULT 'empleado'");
        }

        if (!self::constraintExists($db, 'users', 'fk_users_branch')) {
            $db->exec("ALTER TABLE users ADD CONSTRAINT fk_users_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL");
        }

        $db->exec("INSERT IGNORE INTO branches (name, address) VALUES ('Sucursal Principal', 'Dirección principal')");
        $db->exec("UPDATE users SET branch_id = 1 WHERE username = 'admin' AND branch_id IS NULL");
    }

    private static function runMigration004(PDO $db): void
    {
        self::ensureColumn($db, 'restaurant_tables', 'pos_x', 'INT DEFAULT 0');
        self::ensureColumn($db, 'restaurant_tables', 'pos_y', 'INT DEFAULT 0');
        self::ensureColumn($db, 'restaurant_tables', 'width', 'INT DEFAULT 1');
        self::ensureColumn($db, 'restaurant_tables', 'height', 'INT DEFAULT 1');
    }

    private static function runMigration005(PDO $db): void
    {
        $db->exec("CREATE TABLE IF NOT EXISTS brands (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(100) NOT NULL UNIQUE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )");

        self::ensureColumn($db, 'products', 'brand_id', 'INT NULL');
        self::ensureColumn($db, 'products', 'image_path', 'VARCHAR(255) NULL');
        self::ensureColumn($db, 'products', 'min_stock', 'INT DEFAULT 5');
        self::ensureColumn($db, 'products', 'unit', "VARCHAR(50) DEFAULT 'unidades'");

        $db->exec("CREATE TABLE IF NOT EXISTS product_branch_stock (
            id INT AUTO_INCREMENT PRIMARY KEY,
            product_id INT NOT NULL,
            branch_id INT NOT NULL,
            stock INT DEFAULT 0,
            UNIQUE KEY uq_product_branch (product_id, branch_id),
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
            FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
        )");

        $db->exec("CREATE TABLE IF NOT EXISTS inventory_movements (
            id INT AUTO_INCREMENT PRIMARY KEY,
            product_id INT NOT NULL,
            branch_id INT NULL,
            type ENUM('entrada', 'salida', 'ajuste') NOT NULL,
            quantity INT NOT NULL,
            previous_stock INT NOT NULL DEFAULT 0,
            new_stock INT NOT NULL DEFAULT 0,
            reason VARCHAR(255) NULL,
            user_id INT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
            FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
        )");
    }

    private static function runMigration009(PDO $db): void
    {
        self::ensureColumn($db, 'products', 'is_daily', 'TINYINT(1) DEFAULT 0');
    }

    private static function runMigration010(PDO $db): void
    {
        self::ensureColumn($db, 'orders', 'updated_by', 'INT NULL');
        $db->exec("ALTER TABLE orders MODIFY COLUMN status ENUM('pendiente', 'en cocina', 'entregado', 'cobrado', 'cancelado') DEFAULT 'pendiente'");

        self::ensureColumn($db, 'cash_movements', 'cancelled_at', 'TIMESTAMP NULL');
        self::ensureColumn($db, 'cash_movements', 'cancelled_by', 'INT NULL');

        if (!self::constraintExists($db, 'orders', 'fk_orders_updated_by')) {
            $db->exec("ALTER TABLE orders ADD CONSTRAINT fk_orders_updated_by FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL");
        }
        if (!self::constraintExists($db, 'cash_movements', 'fk_cash_movements_cancelled_by')) {
            $db->exec("ALTER TABLE cash_movements ADD CONSTRAINT fk_cash_movements_cancelled_by FOREIGN KEY (cancelled_by) REFERENCES users(id) ON DELETE SET NULL");
        }
    }

    private static function runMigration013(PDO $db): void
    {
        self::ensureColumn($db, 'categories', 'type', "VARCHAR(50) DEFAULT 'alimento'");

        $db->exec("CREATE TABLE IF NOT EXISTS product_schedules (
            id INT AUTO_INCREMENT PRIMARY KEY,
            product_id INT NOT NULL,
            monday TINYINT(1) DEFAULT 0,
            tuesday TINYINT(1) DEFAULT 0,
            wednesday TINYINT(1) DEFAULT 0,
            thursday TINYINT(1) DEFAULT 0,
            friday TINYINT(1) DEFAULT 0,
            saturday TINYINT(1) DEFAULT 0,
            sunday TINYINT(1) DEFAULT 0,
            UNIQUE KEY uq_product_schedule_product (product_id),
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
        )");

        self::ensureColumn($db, 'products', 'manages_inventory', 'TINYINT(1) DEFAULT 1');
        self::ensureColumn($db, 'products', 'is_takeaway', 'TINYINT(1) DEFAULT 0');
        self::ensureColumn($db, 'products', 'takeaway_surcharge', 'DECIMAL(10, 2) DEFAULT 0.00');
        if (self::columnExists($db, 'products', 'image_path')) {
            $db->exec("ALTER TABLE products MODIFY COLUMN image_path LONGTEXT NULL");
        } else {
            $db->exec("ALTER TABLE products ADD COLUMN image_path LONGTEXT NULL");
        }

        self::ensureColumn($db, 'restaurant_tables', 'shape', "ENUM('square', 'rectangle', 'circle') DEFAULT 'square'");
        self::ensureColumn($db, 'restaurant_tables', 'seats', 'INT DEFAULT 4');

        $db->exec("CREATE TABLE IF NOT EXISTS cash_registers (
            id INT AUTO_INCREMENT PRIMARY KEY,
            branch_id INT NULL,
            name VARCHAR(100) NOT NULL,
            description TEXT NULL,
            status ENUM('active', 'inactive') DEFAULT 'active',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )");

        self::ensureColumn($db, 'cash_sessions', 'register_id', 'INT NULL');
        self::ensureColumn($db, 'cash_sessions', 'opening_breakdown', 'JSON NULL');
        self::ensureColumn($db, 'cash_sessions', 'closing_breakdown', 'JSON NULL');
        self::ensureColumn($db, 'cash_sessions', 'expected_balance', 'DECIMAL(10, 2) NULL');
        self::ensureColumn($db, 'cash_sessions', 'difference', 'DECIMAL(10, 2) NULL');
        self::ensureColumn($db, 'cash_sessions', 'notes', 'TEXT NULL');

        $db->exec("CREATE TABLE IF NOT EXISTS customers (
            id INT AUTO_INCREMENT PRIMARY KEY,
            identification VARCHAR(20) NOT NULL UNIQUE,
            name VARCHAR(200) NOT NULL,
            email VARCHAR(200),
            phone VARCHAR(20),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )");

        $db->exec("CREATE TABLE IF NOT EXISTS bank_accounts (
            id INT AUTO_INCREMENT PRIMARY KEY,
            bank_name VARCHAR(100) NOT NULL,
            account_number VARCHAR(50) NOT NULL,
            account_type VARCHAR(50),
            owner_name VARCHAR(200),
            owner_id VARCHAR(20),
            qr_path LONGTEXT,
            is_active BOOLEAN DEFAULT TRUE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )");

        $db->exec("CREATE TABLE IF NOT EXISTS order_payments (
            id INT AUTO_INCREMENT PRIMARY KEY,
            order_id INT NOT NULL,
            amount DECIMAL(10, 2) NOT NULL,
            payment_method ENUM('efectivo', 'transferencia', 'tarjeta') NOT NULL,
            bank_account_id INT NULL,
            receipt_image LONGTEXT NULL,
            user_id INT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (order_id) REFERENCES orders(id),
            FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id)
        )");

        self::ensureColumn($db, 'orders', 'daily_number', 'INT DEFAULT 0');
        self::ensureColumn($db, 'orders', 'customer_id', 'INT NULL');
        self::ensureColumn($db, 'orders', 'updated_by', 'INT NULL');
        self::ensureColumn($db, 'orders', 'bank_account_id', 'INT NULL');
        self::ensureColumn($db, 'orders', 'cash_amount', 'DECIMAL(10, 2) NULL');
        self::ensureColumn($db, 'orders', 'transfer_amount', 'DECIMAL(10, 2) NULL');
        self::ensureColumn($db, 'orders', 'notes', 'TEXT NULL');
        $db->exec("ALTER TABLE orders MODIFY COLUMN payment_method ENUM('efectivo', 'transferencia', 'tarjeta', 'mixto') DEFAULT 'efectivo'");
        $db->exec("ALTER TABLE orders MODIFY COLUMN status ENUM('pendiente', 'en cocina', 'entregado', 'cobrado', 'parcial', 'cancelado') DEFAULT 'pendiente'");

        $db->exec("CREATE TABLE IF NOT EXISTS print_queue (
            id INT AUTO_INCREMENT PRIMARY KEY,
            type VARCHAR(50) NOT NULL,
            data JSON NOT NULL,
            status ENUM('pending', 'done', 'failed') DEFAULT 'pending',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            processed_at TIMESTAMP NULL
        )");
    }

    private static function runMigration014(PDO $db): void
    {
        $db->exec("ALTER TABLE users MODIFY COLUMN role ENUM('superadmin', 'admin', 'empleado', 'cajero', 'mesero', 'cocina') NOT NULL DEFAULT 'empleado'");

        $username = getenv('SUPERADMIN_USERNAME');
        if ($username === false || trim((string)$username) === '') {
            $username = $_ENV['SUPERADMIN_USERNAME'] ?? self::DEFAULT_SUPERADMIN_USERNAME;
        }
        $username = trim((string)$username) ?: self::DEFAULT_SUPERADMIN_USERNAME;

        $envPassword = getenv('SUPERADMIN_PASSWORD');
        if ($envPassword === false || $envPassword === '') {
            $envPassword = $_ENV['SUPERADMIN_PASSWORD'] ?? '';
        }

        $stmt = $db->prepare("SELECT id FROM users WHERE username = ?");
        $stmt->execute([$username]);
        $existingId = $stmt->fetchColumn();

        if ($existingId) {
            $db->prepare("UPDATE users SET role = 'superadmin' WHERE id = ?")->execute([$existingId]);
            if (is_string($envPassword) && $envPassword !== '') {
                $db->prepare("UPDATE users SET password = ? WHERE id = ?")
                    ->execute([password_hash($envPassword, PASSWORD_BCRYPT), $existingId]);
            }
            return;
        }

        $hash = (is_string($envPassword) && $envPassword !== '')
            ? password_hash($envPassword, PASSWORD_BCRYPT)
            : self::DEFAULT_SUPERADMIN_PASSWORD_HASH;

        $db->prepare("INSERT INTO users (username, password, role, branch_id) VALUES (?, ?, 'superadmin', NULL)")
            ->execute([$username, $hash]);
    }

    private static function columnExists(PDO $db, string $table, string $column): bool
    {
        $stmt = $db->prepare("SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?");
        $stmt->execute([$table, $column]);
        return (int)$stmt->fetchColumn() > 0;
    }

    private static function constraintExists(PDO $db, string $table, string $constraint): bool
    {
        $stmt = $db->prepare("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?");
        $stmt->execute([$table, $constraint]);
        return (int)$stmt->fetchColumn() > 0;
    }

    private static function ensureColumn(PDO $db, string $table, string $column, string $definition): void
    {
        if (!self::columnExists($db, $table, $column)) {
            $db->exec("ALTER TABLE `{$table}` ADD COLUMN `{$column}` {$definition}");
        }
    }
}
