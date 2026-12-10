<?php
declare(strict_types=1);

function record_database_time(string $sql, float $start): void {
    preg_match('/^\s*(\w+)/', $sql, $match);
    $operation = strtoupper($match[1] ?? 'OTHER');
    $entry = $GLOBALS['database_timing'][$operation] ?? ['count'=>0, 'ms'=>0.0];
    $entry['count']++;
    $entry['ms'] += (microtime(true) - $start) * 1000;
    $GLOBALS['database_timing'][$operation] = $entry;
}

class TimedStatement extends PDOStatement {
    protected function __construct() {}

    public function execute(?array $params = null): bool {
        $start = microtime(true);
        try {
            return parent::execute($params);
        } finally {
            record_database_time($this->queryString, $start);
        }
    }
}

class TimedDatabase extends PDO {
    public function query(string $query, ?int $fetchMode = null, mixed ...$fetchModeArgs): PDOStatement|false {
        $start = microtime(true);
        try {
            return $fetchMode === null ? parent::query($query) : parent::query($query, $fetchMode, ...$fetchModeArgs);
        } finally {
            record_database_time($query, $start);
        }
    }

    public function exec(string $statement): int|false {
        $start = microtime(true);
        try {
            return parent::exec($statement);
        } finally {
            record_database_time($statement, $start);
        }
    }

    public function commit(): bool {
        $start = microtime(true);
        try {
            return parent::commit();
        } finally {
            record_database_time('COMMIT', $start);
        }
    }
}
