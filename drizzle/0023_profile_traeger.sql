-- Profile schalten Funktionen (Spec Kap. 6.10). Vorhandene Bereiche ohne Profil
-- hatten bisher alle Funktionen; damit nichts verschwindet, bekommen sie „Träger“.
UPDATE "area" SET "profiles" = '{carrier}' WHERE cardinality("profiles") = 0;
