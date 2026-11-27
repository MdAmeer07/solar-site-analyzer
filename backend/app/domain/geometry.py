"""Small spatial helpers for the draw-an-area feature.

Polygons are sequences of (latitude, longitude) pairs in degrees. These helpers
are intended for locally sized areas that do not cross the antimeridian or poles.
"""

import math
from collections.abc import Sequence

Point = tuple[float, float]
EARTH_RADIUS_KM = 6371.0088


def point_in_polygon(lat: float, lng: float, polygon: Sequence[Point]) -> bool:
    """Ray-casting test. Points exactly on an edge may fall on either side."""
    inside = False
    previous = polygon[-1]
    for current in polygon:
        (lat_a, lng_a), (lat_b, lng_b) = previous, current
        if (lat_a > lat) != (lat_b > lat):
            crossing = lng_a + (lat - lat_a) / (lat_b - lat_a) * (lng_b - lng_a)
            if lng < crossing:
                inside = not inside
        previous = current
    return inside


def polygon_area_km2(polygon: Sequence[Point]) -> float:
    """Approximate area on a sphere using an equal-area (sinusoidal) projection."""
    origin_lng = polygon[0][1]
    projected = [
        (
            EARTH_RADIUS_KM * math.radians(lng - origin_lng) * math.cos(math.radians(lat)),
            EARTH_RADIUS_KM * math.radians(lat),
        )
        for lat, lng in polygon
    ]
    twice_area = sum(
        x1 * y2 - x2 * y1
        for (x1, y1), (x2, y2) in zip(projected, projected[1:] + projected[:1], strict=True)
    )
    return abs(twice_area) / 2
