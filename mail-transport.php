<?php
declare(strict_types=1);

function readSmtpReplyCode($connection, float $deadline): int
{
    $replyCode = null;
    do {
        $remaining = (int) (($deadline - microtime(true)) * 1000000);
        if ($remaining <= 0) {
            return 0;
        }
        stream_set_timeout($connection, intdiv($remaining, 1000000), $remaining % 1000000);
        $line = @fgets($connection, 513);
        if ($line === false || !str_ends_with($line, "\r\n") || !preg_match('/^(\d{3})([ -]|\r)/', $line, $matches)) {
            return 0;
        }
        $code = (int) $matches[1];
        $replyCode ??= $code;
        if ($replyCode !== $code) {
            return 0;
        }
    } while ($matches[2] === '-');

    return $replyCode;
}

function sendConfirmationToRelay(string $recipient, string $subject, string $html, string $headers): bool
{
    if (!function_exists('mail') || !filter_var($recipient, FILTER_VALIDATE_EMAIL)) {
        return false;
    }

    $encodedSubject = mb_encode_mimeheader($subject, 'UTF-8', 'B', "\r\n");
    if (trim((string) ini_get('sendmail_path')) !== '') {
        return @mail($recipient, $encodedSubject, $html, $headers);
    }

    $configuredSender = trim((string) ini_get('sendmail_from'));
    $sender = filter_var($configuredSender, FILTER_VALIDATE_EMAIL)
        ? $configuredSender : 'concierge@mostar-sanctuary.ba';

    $host = trim((string) (ini_get('SMTP') ?: '127.0.0.1'), '[]');
    $port = (int) ini_get('smtp_port');
    if ($port < 1 || $port > 65535) {
        return false;
    }
    $address = filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) ? "[{$host}]" : $host;
    if ($address === $host && !preg_match('/^[a-z0-9.-]+$/iD', $host)) {
        return false;
    }

    $connection = @stream_socket_client("tcp://{$address}:{$port}", $error, $message, 1.0);
    if ($connection === false) {
        return false;
    }

    try {
        $deadline = microtime(true) + 3.0;
        if (readSmtpReplyCode($connection, $deadline) !== 220) {
            return false;
        }

        $commands = [
            ['HELO localhost', [250]],
            ["MAIL FROM:<{$sender}>", [250]],
            ["RCPT TO:<{$recipient}>", [250, 251]],
            ['DATA', [354]],
        ];
        foreach ($commands as [$command, $codes]) {
            $line = $command . "\r\n";
            if (@fwrite($connection, $line) !== strlen($line) || !in_array(readSmtpReplyCode($connection, $deadline), $codes, true)) {
                return false;
            }
        }

        $data = "Date: " . gmdate('D, d M Y H:i:s +0000') . "\r\n"
            . "To: {$recipient}\r\nSubject: {$encodedSubject}\r\n{$headers}\r\n"
            . "Content-Transfer-Encoding: base64\r\n\r\n"
            . chunk_split(base64_encode($html), 76, "\r\n") . ".\r\n";
        if (@fwrite($connection, $data) !== strlen($data) || readSmtpReplyCode($connection, $deadline) !== 250) {
            return false;
        }

        @fwrite($connection, "QUIT\r\n");
        return true;
    } finally {
        fclose($connection);
    }
}
