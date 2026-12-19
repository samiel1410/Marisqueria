<?php

namespace App\Infrastructure\Http;

use App\Infrastructure\Persistence\Database;
use PDO;
use Exception;

class BankController {

    public function index(): void {
        AuthMiddleware::handle();
        $db = Database::getConnection();
        $stmt = $db->query("SELECT * FROM bank_accounts WHERE is_active = 1 ORDER BY bank_name ASC");
        echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    public function store(): void {
        AuthMiddleware::checkRole(['admin']);
        
        // Try JSON first, fallback to $_POST (FormData)
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        if (empty($data)) {
            $data = $_POST;
        }

        if (empty($data['bank_name']) || empty($data['account_number'])) {
            http_response_code(400);
            echo json_encode(['error' => 'Bank name and account number required']);
            return;
        }

        $db = Database::getConnection();
        if (!empty($data['id'])) {
            $id = (int)$data['id'];
            $stmt = $db->prepare("UPDATE bank_accounts SET bank_name = ?, account_number = ?, account_type = ?, owner_name = ?, owner_id = ? WHERE id = ?");
            $stmt->execute([
                $data['bank_name'],
                $data['account_number'],
                $data['account_type'] ?? '',
                $data['owner_name'] ?? '',
                $data['owner_id'] ?? '',
                $id
            ]);
        } else {
            $stmt = $db->prepare("INSERT INTO bank_accounts (bank_name, account_number, account_type, owner_name, owner_id) VALUES (?, ?, ?, ?, ?)");
            $stmt->execute([
                $data['bank_name'],
                $data['account_number'],
                $data['account_type'] ?? '',
                $data['owner_name'] ?? '',
                $data['owner_id'] ?? ''
            ]);
            $id = (int)$db->lastInsertId();
        }

        // Handle QR Upload if present in the same request
        if (isset($_FILES['qr']) && $id) {
            $path = $this->uploadQrFile($_FILES['qr'], $id);
            if ($path) {
                $db->prepare("UPDATE bank_accounts SET qr_path = ? WHERE id = ?")->execute([$path, $id]);
            }
        }

        echo json_encode(['message' => 'Bank account saved', 'id' => $id]);
    }

    public function delete(): void {
        AuthMiddleware::checkRole(['admin']);
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        if (empty($data['id'])) {
            http_response_code(400);
            echo json_encode(['error' => 'ID required']);
            return;
        }
        $db = Database::getConnection();
        $db->prepare("UPDATE bank_accounts SET is_active = 0 WHERE id = ?")->execute([$data['id']]);
        echo json_encode(['message' => 'Bank account deactivated']);
    }

    public function uploadQr(): void {
        AuthMiddleware::checkRole(['admin']);
        if (!isset($_FILES['qr']) || !isset($_POST['id'])) {
            http_response_code(400);
            echo json_encode(['error' => 'QR image and account ID required']);
            return;
        }

        $id = (int)$_POST['id'];
        $path = $this->uploadQrFile($_FILES['qr'], $id);

        if ($path) {
            $db = Database::getConnection();
            $db->prepare("UPDATE bank_accounts SET qr_path = ? WHERE id = ?")->execute([$path, $id]);
            echo json_encode(['message' => 'QR uploaded', 'path' => $path]);
        } else {
            http_response_code(500);
            echo json_encode(['error' => 'Failed to process QR upload']);
        }
    }

    private function uploadQrFile(array $file, $id): ?string {
        $uploadDir = __DIR__ . "/../../../public/uploads/qrs/";
        $isVercel = strpos(__DIR__, '/var/task') !== false;
        $id = (int)$id;

        $allowedExtensions = ['jpg', 'jpeg', 'png', 'webp'];
        $allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
        $type = strtolower(pathinfo($file['name'] ?? '', PATHINFO_EXTENSION));
        if (!in_array($type, $allowedExtensions, true)) {
            return null;
        }
        if (function_exists('mime_content_type')) {
            $detectedMime = @mime_content_type($file['tmp_name']);
            if (!$detectedMime || !in_array($detectedMime, $allowedMimes, true)) {
                return null;
            }
        }
        $src = null;

        // Try to create image resource
        try {
            if (($type == 'jpg' || $type == 'jpeg') && function_exists('imagecreatefromjpeg')) {
                $src = @imagecreatefromjpeg($file['tmp_name']);
            } elseif ($type == 'png' && function_exists('imagecreatefrompng')) {
                $src = @imagecreatefrompng($file['tmp_name']);
            } elseif ($type == 'webp' && function_exists('imagecreatefromwebp')) {
                $src = @imagecreatefromwebp($file['tmp_name']);
            }
        } catch (\Exception $e) {
            $src = null;
        }

        if ($src) {
            // Resize if too large (QR codes don't need to be huge, 500px is plenty)
            $width = imagesx($src);
            $height = imagesy($src);
            if ($width > 500) {
                $newWidth = 500;
                $newHeight = ($height / $width) * $newWidth;
                $tmp = imagecreatetruecolor($newWidth, $newHeight);
                imagealphablending($tmp, false);
                imagesavealpha($tmp, true);
                imagecopyresampled($tmp, $src, 0, 0, 0, 0, $newWidth, $newHeight, $width, $height);
                imagedestroy($src);
                $src = $tmp;
            }

            // Compress
            ob_start();
            $compressed = false;
            $mimeType = 'image/jpeg';
            if (function_exists('imagewebp')) {
                $compressed = @imagewebp($src, null, 60);
                $mimeType = 'image/webp';
            } elseif (function_exists('imagejpeg')) {
                $compressed = @imagejpeg($src, null, 70);
                $mimeType = 'image/jpeg';
            }
            $data = ob_get_clean();
            imagedestroy($src);

            if ($compressed && !empty($data)) {
                if ($isVercel || (!is_dir($uploadDir) && !@mkdir($uploadDir, 0777, true)) || !@is_writable($uploadDir)) {
                    return 'data:' . $mimeType . ';base64,' . base64_encode($data);
                }

                $extension = ($mimeType == 'image/webp') ? '.webp' : '.jpg';
                $fileName = "qr_bank_" . $id . "_" . bin2hex(random_bytes(6)) . $extension;
                if (file_put_contents($uploadDir . $fileName, $data)) {
                    return "/uploads/qrs/" . $fileName;
                }
            }
        }
        
        // Fallback to original Base64 if compression failed or skipped
        if ($isVercel) {
            $imageData = @file_get_contents($file['tmp_name']);
            if ($imageData) {
                $mimeType = @mime_content_type($file['tmp_name']) ?: 'image/' . $type;
                if (in_array($mimeType, $allowedMimes, true)) {
                    return 'data:' . $mimeType . ';base64,' . base64_encode($imageData);
                }
            }
        }

        // Final fallback: try move_uploaded_file if not on Vercel
        if (!$isVercel) {
            if (!is_dir($uploadDir) && !@mkdir($uploadDir, 0755, true)) {
                return null;
            }
            if (is_writable($uploadDir)) {
                $ext = ($type === 'jpeg') ? 'jpg' : $type;
                $fileName = "qr_bank_" . $id . "_" . bin2hex(random_bytes(6)) . "." . $ext;
                if (move_uploaded_file($file['tmp_name'], $uploadDir . $fileName)) {
                    return "/uploads/qrs/" . $fileName;
                }
            }
        }

        return null;
    }
}
