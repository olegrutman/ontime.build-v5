import unittest

import numpy as np

from render import animation_frame, composite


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


if __name__ == "__main__":
    unittest.main()