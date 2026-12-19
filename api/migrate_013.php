<?php

require_once __DIR__ . '/vendor/autoload.php';

use Dotenv\Dotenv;
use App\Infrastructure\Persistence\Database;

if (file_exists(__DIR__ . '/../.env')) {
    Dotenv::createImmutable(__DIR__ . '/..')->load();
} elseif (file_exists(__DIR__ . '/.env')) {
    Dotenv::createImmutable(__DIR__)->load();
}

try {
    $db = Database::getConnection();
    $db->exec("CREATE TABLE IF NOT EXISTS migrations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        migration_name VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )");

    $columnExists = function (string $table, string $column) use ($db): bool {
        $stmt = $db->prepare("SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?");
        $stmt->execute([$table, $column]);
        return (int)$stmt->fetchColumn() > 0;
    };

    $ensureColumn = function (string $table, string $column, string $definition) use ($db, $columnExists): void {
        if (!$columnExists($table, $column)) {
            $db->exec("ALTER TABLE `{$table}` ADD COLUMN `{$column}` {$definition}");
        }
    };

    $ensureColumn('categories', 'type', "VARCHAR(50) DEFAULT 'alimento'");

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

    $ensureColumn('products', 'manages_inventory', 'TINYINT(1) DEFAULT 1');
    $ensureColumn('products', 'is_takeaway', 'TINYINT(1) DEFAULT 0');
    $ensureColumn('products', 'takeaway_surcharge', 'DECIMAL(10, 2) DEFAULT 0.00');
    if ($columnExists('products', 'image_path')) {
        $db->exec("ALTER TABLE products MODIFY COLUMN image_path LONGTEXT NULL");
    } else {
        $db->exec("ALTER TABLE products ADD COLUMN image_path LONGTEXT NULL");
    }

    $ensureColumn('restaurant_tables', 'shape', "ENUM('square', 'rectangle', 'circle') DEFAULT 'square'");
    $ensureColumn('restaurant_tables', 'seats', 'INT DEFAULT 4');

    $db->exec("CREATE TABLE IF NOT EXISTS cash_registers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        branch_id INT NULL,
        name VARCHAR(100) NOT NULL,
        description TEXT NULL,
        status ENUM('active', 'inactive') DEFAULT 'active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )");

    $ensureColumn('cash_sessions', 'register_id', 'INT NULL');
    $ensureColumn('cash_sessions', 'opening_breakdown', 'JSON NULL');
    $ensureColumn('cash_sessions', 'closing_breakdown', 'JSON NULL');
    $ensureColumn('cash_sessions', 'expected_balance', 'DECIMAL(10, 2) NULL');
    $ensureColumn('cash_sessions', 'difference', 'DECIMAL(10, 2) NULL');
    $ensureColumn('cash_sessions', 'notes', 'TEXT NULL');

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

    $ensureColumn('orders', 'daily_number', 'INT DEFAULT 0');
    $ensureColumn('orders', 'customer_id', 'INT NULL');
    $ensureColumn('orders', 'updated_by', 'INT NULL');
    $ensureColumn('orders', 'bank_account_id', 'INT NULL');
    $ensureColumn('orders', 'cash_amount', 'DECIMAL(10, 2) NULL');
    $ensureColumn('orders', 'transfer_amount', 'DECIMAL(10, 2) NULL');
    $ensureColumn('orders', 'notes', 'TEXT NULL');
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

    $stmt = $db->prepare("INSERT INTO migrations (migration_name) VALUES (?) ON DUPLICATE KEY UPDATE migration_name = migration_name");
    $stmt->execute(['013_schema_consistency.sql']);

    echo "Migration 013 completed successfully.\n";
} catch (Throwable $e) {
    fwrite(STDERR, "Error: " . $e->getMessage() . "\n");
    exit(1);
}
