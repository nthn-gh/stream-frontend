-- STREAM v2 seed: the 7 exercises from the old project, with their original ids so that
-- plans, logs and any client that references these ids keep working.
-- NOTE: several `instructions` values below are placeholders ("...") in the source data.
insert into public.exercises
  (id, name, description, category, difficulty, instructions, target_joints,
   duration_minutes, duration_seconds, created_at)
values
  ('143d5922-5ab2-4492-a889-157ba3feabac', 'Elbow Extension',     'Straighten arm at elbow joint',
   'upper_body', 'medium', 'Sit or stand with good posture...',          array['elbow'],    10, 600, '2026-03-30T13:07:53.726664+00'),
  ('28fa63c5-6040-48c2-b140-3627aaf4d648', 'Standing Balance',    'Stand on one leg',
   'balance',    'medium', null,                                         null,              10, 600, '2026-03-30T13:07:53.726664+00'),
  ('86f4a712-3427-4f8f-a2cf-844f79b08beb', 'Shoulder Flexion',    'Raise arm forward and upward',
   'upper_body', 'easy',   'Stand with feet shoulder-width apart...',    array['shoulder'], 10, 600, '2026-03-30T11:41:15.95054+00'),
  ('8e494f76-c589-4bd4-9589-e529c54b5b37', 'Knee Extension',      'Straighten leg',
   'lower_body', 'medium', null,                                         array['knee'],     10, 600, '2026-03-30T13:07:53.726664+00'),
  ('9e8b1f2b-5f16-4bfb-b312-6283cb7b834a', 'Neck Rotation',       'Gentle neck stretches',
   'flexibility','easy',   null,                                         array['neck'],     10, 600, '2026-03-30T13:07:53.726664+00'),
  ('a620e1c6-e030-4e56-b480-4f282df1dff1', 'Balance Training',    'Stand on one leg',
   'balance',    'medium', 'Stand near a wall for support...',           null,              10, 600, '2026-03-30T11:41:15.95054+00'),
  ('ad26ad46-c263-4d8f-a8ce-71cec1a4bb05', 'Ankle Dorsiflexion',  'Pull toes toward shin',
   'lower_body', 'easy',   'Sit with leg extended...',                   array['ankle'],    10, 600, '2026-03-30T11:41:15.95054+00')
on conflict (id) do nothing;
