<?php

declare(strict_types=1);

namespace App\Core;

/**
 * Security / activity log stored in the `logs` table.
 */
final class Logger
{
    public static function log(string $event, string $message = '', string $level = 'info', ?int $adminId = null): void
    {
        try {
            DB::insert('logs', [
                'level'      => mb_substr($level, 0, 16),
                'event'      => mb_substr($event, 0, 64),
                'message'    => mb_substr($message, 0, 1000),
                'ip'         => self::ip(),
                'user_agent' => mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255),
                'admin_id'   => $adminId ?? (Auth::id() ?: null),
                'created_at' => date('Y-m-d H:i:s'),
            ]);
            // Occasional pruning keeps the table small on shared hosting.
            if (random_int(1, 50) === 1) {
                $days = max(7, (int) Settings::get('log_retention_days', 90));
                DB::run('DELETE FROM ' . DB::t('logs') . ' WHERE `created_at` < ?', [date('Y-m-d H:i:s', time() - $days * 86400)]);
            }
        } catch (\Throwable $e) {
            error_log('[Pingto] log failed: ' . $e->getMessage());
        }
    }

    /**
     * Client IP. Proxy headers are ignored unless explicitly trusted, so an
     * attacker cannot spoof their address to dodge login rate limiting.
     */
    public static function ip(): string
    {
        $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
        if ((string) Settings::get('trust_proxy', '0') === '1') {
            foreach (['HTTP_CF_CONNECTING_IP', 'HTTP_X_FORWARDED_FOR'] as $h) {
                if (!empty($_SERVER[$h])) {
                    $cand = trim(explode(',', (string) $_SERVER[$h])[0]);
                    if (filter_var($cand, FILTER_VALIDATE_IP)) {
                        return $cand;
                    }
                }
            }
        }
        return filter_var($ip, FILTER_VALIDATE_IP) ? $ip : '0.0.0.0';
    }
}
