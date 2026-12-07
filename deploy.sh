#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$HOME/playza"
PUBLIC_HTML="$HOME/public_html"

echo "==> Deploying PlayZa from origin/main..."
cd "$APP_DIR"

# 1. Sync tracked files with origin/main (keeps .env and uploaded files untouched)
git fetch origin main
git reset --hard origin/main

echo "==> Current commit: $(git log -1 --oneline)"

# 2. Install PHP dependencies
echo "==> Installing Composer dependencies..."
composer install --no-dev --optimize-autoloader --no-interaction

# 3. Install JS dependencies if needed & build Vite assets
if [ ! -d "$APP_DIR/node_modules/laravel-echo" ]; then
    echo "==> Installing Node dependencies..."
    npm install --legacy-peer-deps
fi
echo "==> Building frontend assets..."
npm run build

# 4. Ensure public_html symlinks point to Laravel's public assets & uploads
echo "==> Syncing public_html symlinks..."
mkdir -p "$APP_DIR/public/uploads/facilities" "$APP_DIR/public/images" "$APP_DIR/public/audio" "$APP_DIR/storage/app/public"

rm -rf "$PUBLIC_HTML/build" "$PUBLIC_HTML/uploads" "$PUBLIC_HTML/images" "$PUBLIC_HTML/audio" "$PUBLIC_HTML/storage" "$PUBLIC_HTML/sw.js" "$PUBLIC_HTML/manifest.json"
ln -s "$APP_DIR/public/build" "$PUBLIC_HTML/build"
ln -s "$APP_DIR/public/uploads" "$PUBLIC_HTML/uploads"
ln -s "$APP_DIR/public/images" "$PUBLIC_HTML/images"
ln -s "$APP_DIR/public/audio" "$PUBLIC_HTML/audio"
ln -s "$APP_DIR/storage/app/public" "$PUBLIC_HTML/storage"
ln -s "$APP_DIR/public/sw.js" "$PUBLIC_HTML/sw.js"
ln -s "$APP_DIR/public/manifest.json" "$PUBLIC_HTML/manifest.json"

chmod 755 "$APP_DIR"
chmod -R a+rX "$APP_DIR/public/build" "$APP_DIR/public/uploads" "$APP_DIR/public/images" "$APP_DIR/public/audio"
chmod -R 775 "$APP_DIR/storage" "$APP_DIR/bootstrap/cache"

# 5. Run migrations & refresh Laravel caches
echo "==> Running migrations and refreshing caches..."
php artisan migrate --force
php artisan optimize:clear
php artisan config:cache
php artisan route:cache

echo ""
echo "âœ“ PlayZa deployed cleanly! ($(git log -1 --oneline))"
