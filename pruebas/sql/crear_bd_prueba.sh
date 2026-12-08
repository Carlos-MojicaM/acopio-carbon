cd /home/claude/acopio-carbon/supabase
sudo -u postgres psql -q -c "drop database if exists t26" -c "create database t26" >/dev/null
sudo -u postgres psql -q -d t26 -v ON_ERROR_STOP=1 -f /tmp/stubs.sql -f esquema.sql -f datos_por_rol_v2_5.sql >/dev/null 2>&1
sudo -u postgres psql -q -d t26 -f datos_demo.sql >/dev/null 2>&1
sudo -u postgres psql -q -d t26 -v ON_ERROR_STOP=1 -f hornos_trazabilidad_v2_6.sql 2>&1 | tail -1
sudo -u postgres psql -q -d t26 -f /tmp/roles.sql >/dev/null 2>&1
sudo -u postgres psql -q -d t26 -c "grant usage on schema public to authenticated; grant all on all tables in schema public to authenticated; grant execute on all functions in schema public to authenticated;"
sudo -u postgres psql -d t26 -At -c "select id from acopios order by codigo limit 1"
