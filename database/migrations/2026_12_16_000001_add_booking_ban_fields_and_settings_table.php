<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->timestamp('booking_banned_until')->nullable()->after('status');
            $table->string('booking_ban_reason')->nullable()->after('booking_banned_until');
            $table->timestamp('booking_ban_reset_at')->nullable()->after('booking_ban_reason');
        });

        Schema::create('app_settings', function (Blueprint $table) {
            $table->id();
            $table->string('key', 191)->unique();
            $table->text('value')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('app_settings');

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['booking_banned_until', 'booking_ban_reason', 'booking_ban_reset_at']);
        });
    }
};
