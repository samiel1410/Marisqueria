<?php

namespace App\Infrastructure\Http;

use Firebase\JWT\JWT;
use Firebase\JWT\Key;
use Exception;

class AuthMiddleware {
    public const ADMIN_ROLES = ['admin', 'superadmin'];

    public static function isAdmin(?object $user): bool {
        return in_array($user->role ?? '', self::ADMIN_ROLES, true);
    }

    public static function isSuperAdmin(?object $user): bool {
        return ($user->role ?? '') === 'superadmin';
    }

    public static function getSecret(): string {
        $secret = getenv('JWT_SECRET');
        if ($secret === false || $secret === '') {
            $secret = $_ENV['JWT_SECRET'] ?? $_SERVER['JWT_SECRET'] ?? '';
        }
        if (!is_string($secret) || $secret === '' || $secret === 'default_secret') {
            throw new \RuntimeException('JWT_SECRET is not configured');
        }
        return $secret;
    }

    public static function handle(): ?object {
        $authHeader = $_SERVER['HTTP_AUTHORIZATION']
            ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
            ?? '';

        if ($authHeader === '' && function_exists('getallheaders')) {
            $headers = getallheaders();
            $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';
        }

        $jwt = null;
        if ($authHeader && preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
            $jwt = $matches[1];
        }

        if (!$jwt) {
            http_response_code(401);
            header('WWW-Authenticate: Bearer');
            echo json_encode(['error' => 'Authentication required']);
            exit;
        }

        try {
            $secretKey = self::getSecret();
            $decoded = JWT::decode($jwt, new Key($secretKey, 'HS256'));
            if (($decoded->iss ?? null) !== 'marisqueria-pos'
                || ($decoded->aud ?? null) !== 'marisqueria-users'
                || !isset($decoded->data) || !is_object($decoded->data)
                || !isset($decoded->data->id, $decoded->data->role)) {
                throw new Exception('Invalid token claims');
            }
            return $decoded->data;
        } catch (Exception $e) {
            http_response_code(401);
            header('WWW-Authenticate: Bearer');
            echo json_encode(['error' => 'Invalid or expired token']);
            exit;
        }
    }
    public static function checkRole(array $allowedRoles): object {
        $user = self::handle();
        $role = $user->role ?? '';
        if ($role !== 'superadmin' && !in_array($role, $allowedRoles, true)) {
            http_response_code(403);
            echo json_encode(['error' => 'Permission denied']);
            exit;
        }
        return $user;
    }
}

// Polyfill for apache_request_headers if not running under Apache
if (!function_exists('apache_request_headers')) {
    function apache_request_headers() {
        $arh = array();
        $rx_http = '/\AHTTP_/';
        foreach ($_SERVER as $key => $val) {
            if (preg_match($rx_http, $key)) {
                $arh_key = preg_replace($rx_http, '', $key);
                $rx_matches = array();
                $rx_matches = explode('_', $arh_key);
                if (count($rx_matches) > 0 and strlen($arh_key) > 2) {
                    foreach ($rx_matches as $ak_key => $ak_val) $rx_matches[$ak_key] = ucfirst(strtolower($ak_val));
                    $arh_key = implode('-', $rx_matches);
                }
                $arh[$arh_key] = $val;
            }
        }
        return $arh;
    }
}
