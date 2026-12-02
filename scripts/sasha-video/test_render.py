import unittest

import numpy as np

from render import animation_frame, composite, overlay_position


class PresenterSafetyTests(unittest.TestCase):
    def test_animation_respects_frame_timing_and_loops(self):
        first, second = object(), object()
        sprite = ([first, second], [0.18, 0.10])
        self.assertIs(animation_frame(sprite, 0.17), first)
        self.assertIs(animation_frame(sprite, 0.19), second)
        self.assertIs(animation_frame(sprite, 0.30), first)

    def test_transparent_pixels_preserve_source_recording(self):
        canvas = np.full((3, 3, 3), 50, dtype=np.uint8)
        sprite = np.zeros((2, 2, 4), dtype=np.uint8)
        composite(canvas, sprite, 1, 1)
        np.testing.assert_array_equal(canvas, np.full((3, 3, 3), 50))

    def test_presenter_cannot_be_clipped(self):
        with self.assertRaises(ValueError):
            composite(np.zeros((3, 3, 3), dtype=np.uint8),
                      np.zeros((2, 2, 4), dtype=np.uint8), 2, 2)

    def test_overlay_stays_in_original_recording_and_clear_of_captions(self):
        for width, height in [(1280, 800), (1920, 1080), (394, 800)]:
            w, h = round(width*0.15), round(height*0.30)
            x, y = overlay_position(width, height, w, h, (width/2, height/2))
            self.assertGreaterEqual(x, 0)
            self.assertGreaterEqual(y, 0)
            self.assertLessEqual(x+w, width)
            self.assertLessEqual(y+h, height*0.80)

    def test_overlay_moves_away_from_active_control(self):
        position = overlay_position(1280, 800, 192, 240, (1180, 500))
        self.assertEqual(position, (1072, 80))

    def test_overlay_does_not_add_a_side_lane(self):
        canvas = np.full((800, 1280, 3), 50, dtype=np.uint8)
        sprite = np.full((240, 192, 4), 255, dtype=np.uint8)
        x, y = overlay_position(1280, 800, 192, 240, (640, 400))
        composite(canvas, sprite, x, y)
        self.assertEqual(canvas.shape, (800, 1280, 3))
        np.testing.assert_array_equal(canvas[640:], np.full((160, 1280, 3), 50))


if __name__ == "__main__":
    unittest.main()