-- Preserve project layout and List selections across the map rename.
UPDATE settings
SET value = json_set(value, '$.memoryMode', 'Yggdrasil')
WHERE key GLOB 'layout:*' AND json_valid(value)
  AND json_extract(value, '$.memoryMode') = 'Atlas';

UPDATE settings
SET value = json_remove(
  json_set(value, '$.yggdrasilZoom', json_extract(value, '$.atlasZoom')),
  '$.atlasZoom'
)
WHERE key GLOB 'layout:*' AND json_valid(value)
  AND json_type(value, '$.atlasZoom') = 'integer';
