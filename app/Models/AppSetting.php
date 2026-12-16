<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

class AppSetting extends Model
{
    protected $fillable = ['key', 'value'];

    public const VALID_BAN_UNITS = ['day', 'week', 'month', 'year'];

    public static function getValue(string $key, mixed $default = null): mixed
    {
        $row = static::where('key', $key)->first();
        return $row ? $row->value : $default;
    }

    public static function setValue(string $key, mixed $value): void
    {
        static::updateOrCreate(
            ['key' => $key],
            ['value' => (string) $value]
        );
    }

    /**
     * @return array{value: int, unit: string}
     */
    public static function getBanDuration(): array
    {
        $value = max(1, (int) static::getValue('ban_duration_value', 1));
        $unit = (string) static::getValue('ban_duration_unit', 'week');
        if (!in_array($unit, self::VALID_BAN_UNITS, true)) {
            $unit = 'week';
        }

        return [
            'value' => $value,
            'unit' => $unit,
        ];
    }

    public static function calculateBanUntil(?int $value = null, ?string $unit = null): Carbon
    {
        $defaults = static::getBanDuration();
        $amount = max(1, $value ?? $defaults['value']);
        $chosenUnit = in_array($unit, self::VALID_BAN_UNITS, true) ? $unit : $defaults['unit'];

        $now = now();

        return match ($chosenUnit) {
            'day' => $now->addDays($amount),
            'week' => $now->addWeeks($amount),
            'month' => $now->addMonths($amount),
            'year' => $now->addYears($amount),
            default => $now->addWeek(),
        };
    }

    public static function formatDurationLabel(int $value, string $unit): string
    {
        return $value . ' ' . $unit . ($value === 1 ? '' : 's');
    }
}
