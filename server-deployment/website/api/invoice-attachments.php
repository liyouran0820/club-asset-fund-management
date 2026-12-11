<?php
declare(strict_types=1);

const INVOICE_ATTACHMENT_REVISION_HEADER = 'X-ClubAsset-Invoice-Revision: 2';
const INVOICE_ATTACHMENT_EXTENSIONS = [
    'image/png' => '.png',
    'image/jpeg' => '.jpg',
    'image/webp' => '.webp',
    'image/svg+xml' => '.svg',
];

function invoice_attachment_media_type(string $bytes): ?string {
    if ($bytes === '') return null;

    // Historical SVG invoices can be classified as generic text or binary by fileinfo.
    if (preg_match('/\A(?:\xEF\xBB\xBF)?\s*(?:<\?xml\s+[^>]*\?>\s*)?<svg(?=[\s>])/i', $bytes) === 1
        && preg_match('/<\/svg\s*>\s*\z/i', $bytes) === 1) {
        return 'image/svg+xml';
    }

    $mime = (new finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
    return in_array($mime, ['image/png', 'image/jpeg', 'image/webp'], true) ? $mime : null;
}

function invoice_attachment_extension(string $bytes): string {
    $mime = invoice_attachment_media_type($bytes);
    return $mime === null ? '' : INVOICE_ATTACHMENT_EXTENSIONS[$mime];
}

function invoice_attachment_preview(string $bytes): ?string {
    $mime = invoice_attachment_media_type($bytes);
    if ($mime === null) return null;
    if ($mime === 'image/svg+xml' && preg_match(
        '/<!\s*(?:doctype|entity)\b|<\s*(?:script|foreignObject|iframe|object|embed)\b|\bon[a-z]+\s*=|(?:javascript|vbscript):|data\s*:\s*text\/html/i',
        $bytes
    ) !== 0) {
        return null;
    }
    return 'data:'.$mime.';base64,'.base64_encode($bytes);
}
