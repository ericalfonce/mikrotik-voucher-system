# sync-agent/mikrotik_push.rsc
# RouterOS 7+ required (/tool/fetch HTTP POST support)
# Install: paste into RouterOS terminal, then schedule:
#   /system/scheduler add name=voucher-sync interval=5m on-event=voucher-sync-job
#
# BEFORE INSTALLING: replace BACKEND_URL and SYNC_SECRET values below.

:global backendUrl "http://YOUR_VPS_IP:8000"
:global syncSecret "your_shared_secret_change_this"

# --- Sync vouchers ---
:local vData "["
:local sep ""
:foreach u in=[/ip hotspot user find] do={
    :local n [/ip hotspot user get $u name]
    :local p [/ip hotspot user get $u profile]
    :set vData ($vData . $sep . \
        "{\"username\":\"" . $n . "\"," . \
        "\"profile\":\"" . $p . "\"," . \
        "\"uptime_limit\":null,\"data_limit\":null}")
    :set sep ","
}
:set vData ($vData . "]")

/tool/fetch \
    url=($backendUrl . "/sync/vouchers") \
    http-method=post \
    http-header-field=("X-Sync-Secret: " . $syncSecret . ",Content-Type: application/json") \
    http-data=("{\"vouchers\":" . $vData . "}") \
    keep-result=no

# --- Sync active sessions ---
:local sData "["
:set sep ""
:foreach s in=[/ip hotspot active find] do={
    :local mac [/ip hotspot active get $s mac-address]
    :local ip  [/ip hotspot active get $s address]
    :local un  [/ip hotspot active get $s user]
    :set sData ($sData . $sep . \
        "{\"mac\":\"" . $mac . "\"," . \
        "\"ip\":\"" . $ip . "\"," . \
        "\"username\":\"" . $un . "\"," . \
        "\"uptime\":null,\"idle_time\":null}")
    :set sep ","
}
:set sData ($sData . "]")

/tool/fetch \
    url=($backendUrl . "/sync/sessions") \
    http-method=post \
    http-header-field=("X-Sync-Secret: " . $syncSecret . ",Content-Type: application/json") \
    http-data=("{\"sessions\":" . $sData . "}") \
    keep-result=no
