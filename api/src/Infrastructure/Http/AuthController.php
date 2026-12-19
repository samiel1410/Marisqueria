<?php

namespace App\Infrastructure\Http;

use App\Infrastructure\Persistence\Database;
use Firebase\JWT\JWT;
use PDO;

class AuthController {

    public function me(): void {
        $user = AuthMiddleware::handle();
        echo json_encode(['user' => (array)$user]);
    }

    public function login(): void {
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $username = trim((string)($data['username'] ?? ''));
        $password = (string)($data['password'] ?? '');

        if ($username === '' || $password === '') {
            http_response_code(400);
            echo json_encode(['error' => 'Usuario y contraseña requeridos']);
            return;
        }

        $db = Database::getConnection();
        $stmt = $db->prepare("SELECT * FROM users WHERE username = ?");
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password'])) {
            http_response_code(401);
            echo json_encode(['error' => 'Usuario o contraseña incorrectos']);
            return;
        }

        try {
            $key = AuthMiddleware::getSecret();
        } catch (\Throwable $e) {
            error_log('JWT configuration error: ' . $e->getMessage());
            http_response_code(500);
            echo json_encode(['error' => 'Error de configuración del servidor']);
            return;
        }

        $payload = [
            'iss' => 'marisqueria-pos',
            'aud' => 'marisqueria-users',
            'iat' => time(),
            'exp' => time() + (60 * 60 * 8), // 8 hours
            'data' => [
                'id' => $user['id'],
                'username' => $user['username'],
                'role' => $user['role'],
                'branch_id' => $user['branch_id'] ?? null
            ]
        ];

        $jwt = JWT::encode($payload, $key, 'HS256');

        echo json_encode([
            'message' => 'Login successful',
            'token' => $jwt,
            'user' => [
                'id' => $user['id'],
                'username' => $user['username'],
                'role' => $user['role'],
                'branch_id' => $user['branch_id'] ?? null
            ]
        ]);
    }
}
