<?php

namespace App\Infrastructure\Http;

class PrintSignatureController {
    
    /**
     * Handles QZ Tray signature requests.
     * This allows "Silent Printing" without confirmation dialogs.
     * Requires a private key (digital-key.pem) to sign the message.
     */
    public function sign(): void {
        // Clear any previous output to ensure a clean signature
        if (ob_get_length()) ob_clean();
        
        $message = trim(file_get_contents('php://input'));
        if (empty($message)) {
            $message = isset($_GET['request']) ? trim($_GET['request']) : null;
        }

        if (empty($message)) {
            http_response_code(400);
            echo "Message to sign is required";
            exit;
        }

        $privateKey = getenv('QZ_PRIVATE_KEY') ?: ($_ENV['QZ_PRIVATE_KEY'] ?? '');
        if ($privateKey === '') {
            $keyPath = getenv('QZ_PRIVATE_KEY_PATH') ?: ($_ENV['QZ_PRIVATE_KEY_PATH'] ?? __DIR__ . '/../../../digital-key.pem');
            if (is_readable($keyPath)) {
                $privateKey = file_get_contents($keyPath);
            }
        }
        if ($privateKey) {
            $privateKey = str_replace("\\n", "\n", $privateKey);
        }
        if (!$privateKey) {
            error_log('QZ signing key is not configured');
            http_response_code(503);
            echo "Signing service unavailable";
            exit;
        }

        $signature = '';
        
        // Use SHA1 for maximum compatibility with QZ Tray on Windows/Java
        if (openssl_sign($message, $signature, $privateKey, OPENSSL_ALGO_SHA1)) {
            header('Content-Type: text/plain');
            echo base64_encode($signature);
            exit;
        } else {
            error_log('QZ signing failed: ' . openssl_error_string());
            http_response_code(500);
            echo "Signing failed";
            exit;
        }
    }

    /**
     * Returns the public certificate for QZ Tray.
     */
    public function certificate(): void {
        $certificate = getenv('QZ_CERTIFICATE') ?: ($_ENV['QZ_CERTIFICATE'] ?? '');
        if ($certificate === '') {
            $certPath = getenv('QZ_CERTIFICATE_PATH') ?: ($_ENV['QZ_CERTIFICATE_PATH'] ?? __DIR__ . '/../../../digital-certificate.txt');
            if (is_readable($certPath)) {
                $certificate = file_get_contents($certPath);
            }
        }
        if ($certificate) {
            header('Content-Type: text/plain');
            echo $certificate;
        } else {
            http_response_code(404);
            echo "Certificate not found";
        }
    }
}
