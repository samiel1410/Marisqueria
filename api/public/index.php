<?php
error_reporting(E_ALL);
ini_set('display_errors', '0');

function logApplicationError(string $label, string $message): void
{
    $logDir = __DIR__ . '/../scratch';
    if (!is_dir($logDir)) {
        @mkdir($logDir, 0755, true);
    }
    $logLine = date('Y-m-d H:i:s') . " [$label] $message\n";
    @file_put_contents($logDir . '/php_errors.log', $logLine, FILE_APPEND);
    error_log("[$label] $message");
}

set_error_handler(function ($errno, $errstr, $errfile, $errline) {
    if (!(error_reporting() & $errno)) {
        return false;
    }

    logApplicationError("Error $errno", "$errstr in $errfile on line $errline");
    // Warnings and notices are logged, never exposed in responses.
    return true;
});

register_shutdown_function(function () {
    $error = error_get_last();
    if ($error !== null && in_array($error['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) {
        logApplicationError('FATAL', "{$error['message']} in {$error['file']} on line {$error['line']}");
        if (!headers_sent()) {
            http_response_code(500);
            header('Content-Type: application/json; charset=utf-8');
        }
        echo json_encode(['error' => 'Internal server error']);
    }
});

date_default_timezone_set('America/Guayaquil');

require_once __DIR__ . '/../vendor/autoload.php';
use Dotenv\Dotenv;
use App\Infrastructure\Http\Router;

$envLoaded = false;
if (file_exists(__DIR__ . '/../../.env')) {
    $dotenv = Dotenv::createImmutable(__DIR__ . '/../../');
    $dotenv->load();
    $envLoaded = true;
}
if (!$envLoaded && file_exists(__DIR__ . '/../.env')) {
    $dotenv = Dotenv::createImmutable(__DIR__ . '/..');
    $dotenv->load();
}

// CORS Headers
$allowedOrigins = [
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:5175',
    'http://localhost:3000',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:5174',
    'https://marisqueria-pi.vercel.app',
];

$configuredOrigins = getenv('CORS_ALLOWED_ORIGINS') ?: ($_ENV['CORS_ALLOWED_ORIGINS'] ?? '');
if (is_string($configuredOrigins) && $configuredOrigins !== '') {
    foreach (explode(',', $configuredOrigins) as $configuredOrigin) {
        $configuredOrigin = trim($configuredOrigin);
        if ($configuredOrigin !== '') {
            $allowedOrigins[] = $configuredOrigin;
        }
    }
}

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$originAllowed = $origin !== '' && in_array($origin, $allowedOrigins, true);
if ($originAllowed) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, Accept, X-API-Diagnostics-Token');
header('Access-Control-Allow-Credentials: false');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code($origin !== '' && !$originAllowed ? 403 : 204);
    exit;
}

$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$method = $_SERVER['REQUEST_METHOD'];

if (strpos($uri, '/public') !== false) {
    $uri = substr($uri, strpos($uri, '/public') + 7);
} else if (strpos($uri, '/api') !== false) {
    $uri = substr($uri, strpos($uri, '/api') + 4);
}
if (empty($uri)) $uri = '/';
if ($uri[0] !== '/') $uri = '/' . $uri;

// Apply pending database migrations automatically on the first API request after a deploy.
// Health/certificate endpoints stay available even if the database is not configured.
$skipAutoMigration = in_array($uri, ['/', '/qz/certificate', '/qz/download'], true);

if (!$skipAutoMigration) {
    try {
        \App\Infrastructure\Persistence\Migrator::ensureUpToDate();
    } catch (Throwable $e) {
        logApplicationError('Migration', $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        $response = ['error' => 'Database migration failed'];
        $diagnosticsToken = getenv('API_DIAGNOSTICS_TOKEN') ?: ($_ENV['API_DIAGNOSTICS_TOKEN'] ?? '');
        $providedToken = $_SERVER['HTTP_X_API_DIAGNOSTICS_TOKEN'] ?? '';
        if (is_string($diagnosticsToken) && $diagnosticsToken !== ''
            && is_string($providedToken) && hash_equals($diagnosticsToken, $providedToken)) {
            $messages = [];
            for ($cause = $e; $cause !== null; $cause = $cause->getPrevious()) {
                if ($cause->getMessage() !== '') {
                    $messages[] = $cause->getMessage();
                }
            }
            $response['diagnostic'] = implode(' | ', $messages);
            $response['source'] = basename($e->getFile()) . ':' . $e->getLine();
        }
        echo json_encode($response);
        exit;
    }
}

$router = new Router();

$router->add('GET', '/', function () { echo json_encode(['message' => 'La Playita 593 POS API is running']); });

// Auth
$router->add('POST', '/login', [\App\Infrastructure\Http\AuthController::class, 'login']);
$router->add('GET', '/me', [\App\Infrastructure\Http\AuthController::class, 'me']);

// Categories
$router->add('GET', '/categories', [\App\Infrastructure\Http\CategoryController::class, 'index']);
$router->add('POST', '/categories', [\App\Infrastructure\Http\CategoryController::class, 'store']);
$router->add('POST', '/categories/update', [\App\Infrastructure\Http\CategoryController::class, 'update']);
$router->add('POST', '/categories/delete', [\App\Infrastructure\Http\CategoryController::class, 'delete']);

// Products
$router->add('GET', '/products', [\App\Infrastructure\Http\ProductController::class, 'index']);
$router->add('GET', '/products/show', [\App\Infrastructure\Http\ProductController::class, 'show']);
$router->add('POST', '/products', [\App\Infrastructure\Http\ProductController::class, 'store']);
$router->add('POST', '/products/update', [\App\Infrastructure\Http\ProductController::class, 'update']);
$router->add('POST', '/products/delete', [\App\Infrastructure\Http\ProductController::class, 'delete']);

// Brands
$router->add('GET', '/brands', [\App\Infrastructure\Http\BrandController::class, 'index']);
$router->add('POST', '/brands', [\App\Infrastructure\Http\BrandController::class, 'store']);
$router->add('POST', '/brands/update', [\App\Infrastructure\Http\BrandController::class, 'update']);
$router->add('POST', '/brands/delete', [\App\Infrastructure\Http\BrandController::class, 'delete']);

// Inventory
$router->add('GET', '/inventory', [\App\Infrastructure\Http\ProductController::class, 'index']);
$router->add('GET', '/inventory/movements', [\App\Infrastructure\Http\InventoryController::class, 'movements']);
$router->add('GET', '/inventory/report-print', [\App\Infrastructure\Http\InventoryController::class, 'reportPrint']);
$router->add('POST', '/inventory/movement', [\App\Infrastructure\Http\InventoryController::class, 'addMovement']);
$router->add('GET', '/inventory/branch-stock', [\App\Infrastructure\Http\InventoryController::class, 'branchStock']);
$router->add('GET', '/inventory/report', [\App\Infrastructure\Http\InventoryController::class, 'report']);

// Tables
$router->add('GET', '/tables', [\App\Infrastructure\Http\TableController::class, 'index']);
$router->add('POST', '/tables', [\App\Infrastructure\Http\TableController::class, 'store']);
$router->add('POST', '/tables/delete', [\App\Infrastructure\Http\TableController::class, 'delete']);
$router->add('POST', '/tables/update', [\App\Infrastructure\Http\TableController::class, 'updatePositions']);

// Cash
$router->add('GET', '/cash/status', [\App\Infrastructure\Http\CashController::class, 'getCurrentStatus']);
$router->add('GET', '/cash/sessions', [\App\Infrastructure\Http\CashController::class, 'sessions']);
$router->add('GET', '/cash/history', [\App\Infrastructure\Http\CashController::class, 'history']);
$router->add('GET', '/cash/movements', [\App\Infrastructure\Http\CashController::class, 'movements']);
$router->add('POST', '/cash/open', [\App\Infrastructure\Http\CashController::class, 'openSession']);
$router->add('POST', '/cash/close', [\App\Infrastructure\Http\CashController::class, 'closeSession']);
$router->add('POST', '/cash/movement', [\App\Infrastructure\Http\CashController::class, 'addMovement']);
$router->add('POST', '/cash/movement/update', [\App\Infrastructure\Http\CashController::class, 'updateMovement']);
$router->add('POST', '/cash/movement/delete', [\App\Infrastructure\Http\CashController::class, 'deleteMovement']);
$router->add('POST', '/cash/update-breakdown', [\App\Infrastructure\Http\CashController::class, 'updateBreakdowns']);
$router->add('GET', '/cash/session-details', [\App\Infrastructure\Http\CashController::class, 'sessionDetails']);
$router->add('GET', '/cash/session-print', [\App\Infrastructure\Http\CashController::class, 'sessionPrintData']);

// Branches & Users
$router->add('GET', '/branches', [\App\Infrastructure\Http\BranchController::class, 'index']);
$router->add('POST', '/branches', [\App\Infrastructure\Http\BranchController::class, 'store']);
$router->add('POST', '/branches/update', [\App\Infrastructure\Http\BranchController::class, 'update']);
$router->add('POST', '/branches/delete', [\App\Infrastructure\Http\BranchController::class, 'delete']);

$router->add('GET', '/users', [\App\Infrastructure\Http\UserController::class, 'index']);
$router->add('POST', '/users', [\App\Infrastructure\Http\UserController::class, 'store']);
$router->add('POST', '/users/update', [\App\Infrastructure\Http\UserController::class, 'update']);
$router->add('POST', '/users/delete', [\App\Infrastructure\Http\UserController::class, 'delete']);

// Customers & Banks
$router->add('GET', '/customers', [\App\Infrastructure\Http\CustomerController::class, 'index']);
$router->add('GET', '/customers/lookup', [\App\Infrastructure\Http\CustomerController::class, 'lookup']);
$router->add('POST', '/customers', [\App\Infrastructure\Http\CustomerController::class, 'store']);
$router->add('GET', '/banks', [\App\Infrastructure\Http\BankController::class, 'index']);
$router->add('POST', '/banks', [\App\Infrastructure\Http\BankController::class, 'store']);
$router->add('POST', '/banks/delete', [\App\Infrastructure\Http\BankController::class, 'delete']);
$router->add('POST', '/banks/upload-qr', [\App\Infrastructure\Http\BankController::class, 'uploadQr']);

// Product Schedules
$router->add('GET', '/product-schedules', [\App\Infrastructure\Http\ProductScheduleController::class, 'index']);
$router->add('POST', '/product-schedules', [\App\Infrastructure\Http\ProductScheduleController::class, 'save']);
$router->add('GET', '/schedules', [\App\Infrastructure\Http\ProductScheduleController::class, 'index']);
$router->add('POST', '/schedules', [\App\Infrastructure\Http\ProductScheduleController::class, 'save']);

// Orders
$router->add('GET', '/orders', [\App\Infrastructure\Http\OrderController::class, 'index']);
$router->add('GET', '/orders/active', [\App\Infrastructure\Http\OrderController::class, 'getActiveOrders']);
$router->add('GET', '/orders/kitchen', [\App\Infrastructure\Http\OrderController::class, 'getKitchenOrders']);
$router->add('GET', '/orders/table', [\App\Infrastructure\Http\OrderController::class, 'getByTable']);
$router->add('GET', '/orders/details', [\App\Infrastructure\Http\OrderController::class, 'getDetails']);
$router->add('GET', '/orders/print', [\App\Infrastructure\Http\OrderController::class, 'getPrintData']);
$router->add('GET', '/orders/reprint', [\App\Infrastructure\Http\OrderController::class, 'requestRemotePrint']);
$router->add('GET', '/orders/print-kitchen', [\App\Infrastructure\Http\OrderController::class, 'getKitchenPrintData']);
$router->add('GET', '/orders/reprint-kitchen', [\App\Infrastructure\Http\OrderController::class, 'requestRemoteKitchenPrint']);
$router->add('POST', '/orders', [\App\Infrastructure\Http\OrderController::class, 'store']);
$router->add('POST', '/orders/status', [\App\Infrastructure\Http\OrderController::class, 'updateStatus']);
$router->add('POST', '/orders/update', [\App\Infrastructure\Http\OrderController::class, 'update']);
$router->add('POST', '/orders/cancel', [\App\Infrastructure\Http\OrderController::class, 'cancel']);
$router->add('GET', '/transfers', [\App\Infrastructure\Http\OrderController::class, 'getTransfers']);


// Dashboard
$router->add('GET', '/dashboard/stats', [\App\Infrastructure\Http\DashboardController::class, 'getStats']);

// Notifications
$router->add('POST', '/notifications/subscribe', [\App\Infrastructure\Http\NotificationController::class, 'subscribe']);

// QZ Tray Security
$router->add('POST', '/qz/sign', [\App\Infrastructure\Http\PrintSignatureController::class, 'sign']);
$router->add('GET', '/qz/certificate', [\App\Infrastructure\Http\PrintSignatureController::class, 'certificate']);
$router->add('GET', '/qz/download', function() {
    $filePath = __DIR__ . '/../../CERTIFICADO_IMPRESION.crt';
    if (file_exists($filePath)) {
        header('Content-Type: application/x-x509-ca-cert');
        header('Content-Disposition: attachment; filename="CERTIFICADO_IMPRESION.crt"');
        header('Content-Length: ' . filesize($filePath));
        readfile($filePath);
        exit;
    } else {
        http_response_code(404);
        echo "Archivo de certificado no encontrado.";
    }
});

// Print Queue
$router->add('GET', '/print-queue', [\App\Infrastructure\Http\PrintQueueController::class, 'getPending']);
$router->add('POST', '/print-queue/status', [\App\Infrastructure\Http\PrintQueueController::class, 'updateStatus']);

try {
    $router->run($method, $uri);
} catch (Throwable $e) {
    logApplicationError('Unhandled', $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'Internal server error']);
}
