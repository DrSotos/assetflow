#!/bin/sh
set -eu

if [ -z "${DB_URL:-}" ] && [ -n "${RENDER_DATABASE_URL:-}" ]; then
    case "$RENDER_DATABASE_URL" in
        postgres://*@*/*|postgresql://*@*/*)
            export DB_URL="jdbc:postgresql://${RENDER_DATABASE_URL##*@}"
            ;;
        *)
            echo 'RENDER_DATABASE_URL must be a PostgreSQL connection URL.' >&2
            exit 1
            ;;
    esac
fi

exec java -jar /app/app.jar "$@"
