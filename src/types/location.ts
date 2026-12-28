// Shared location types used by RFI and other features

export interface LocationData {
  inside_outside?: 'inside' | 'outside' | undefined;
  level?: string | undefined;
  unit?: string | undefined;
  room_area?: string | undefined;
  custom_room_area?: string | undefined;
  exterior_feature?: string | undefined;
  custom_exterior?: string | undefined;
}

export const ROOM_AREA_OPTIONS = [
  'Kitchen',
  'Bathroom',
  'Living Room',
  'Bedroom',
  'Corridor',
  'Hallway',
  'Garage',
  'Laundry',
  'Storage',
  'Exterior',
  'Other',
];
