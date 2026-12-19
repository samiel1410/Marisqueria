<?php

namespace App\Infrastructure\Http;

class BaseController {
    
    protected function sendJson(array $data, int $statusCode = 200): void {
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($data);
    }
    
    protected function sendError(string $message, int $statusCode = 400, $details = null): void {
        $response = ['error' => $message];
        if ($details !== null) {
            $response['details'] = $details;
        }
        $this->sendJson($response, $statusCode);
    }

    protected function escapeHtml($value): string {
        return htmlspecialchars((string)($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
    
    protected function sendSuccess(array $data = [], string $message = 'Success'): void {
        $response = ['message' => $message];
        if (!empty($data)) {
            $response = array_merge($response, $data);
        }
        $this->sendJson($response);
    }
}
