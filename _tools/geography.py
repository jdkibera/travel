"""Strict publisher schema for inert geographic figures in projected units."""

import math
import re

AREAS = ("land", "water", "woods", "rocks")
LINES = ("grid", "boundaries", "ridges", "rivers", "streams", "beaches",
         "streets", "highways", "bridges", "leaders", "trails", "ferries",
         "roads", "shuttles", "walks", "flights")
POINTS = ("islands", "peaks", "places", "airports", "destinations", "north")
LABELS = ("region", "water", "place", "street", "note", "distance")
BAD = re.compile(r"[<>\x00-\x1f\x7f-\x9f\ud800-\udfff\u202a-\u202e\u2066-\u2069]")


def _require(ok, message):
    if not ok:
        raise ValueError("Geography: " + message)


def _fields(value, keys):
    _require(type(value) is dict and value.keys() == set(keys), "incorrect fields")


def _list(value, maximum, minimum=0):
    _require(type(value) is list and minimum <= len(value) <= maximum, "invalid list size")
    return value


def _text(value, limit, optional=False):
    _require(type(value) is str and len(value) <= limit and not BAD.search(value)
             and (value.strip() or (optional and value == "")), "invalid text")


def _number(value, low, high):
    _require(type(value) in (int, float) and low <= value <= high
             and math.isfinite(value), "invalid coordinate")


def _pair(point, width, height, margin=0):
    x, y = _list(point, 2, 2)
    _number(x, -margin, width + margin)
    _number(y, -margin, height + margin)


def validate(charts):
    """Raise ValueError on a malformed chart. The guide resolver joins option names."""
    budget = 150000
    for chart in _list(charts, 32):
        _fields(chart, ("title", "description", "option", "extent", "areas",
                        "lines", "points", "labels", "planes", "turns", "stops"))
        _text(chart["title"], 240)
        _text(chart["description"], 1200, True)
        _text(chart["option"], 160, True)
        width, height = _list(chart["extent"], 2, 2)
        for dim in (width, height):
            _number(dim, 100, 4096)
        _require(0.25 <= width / height <= 6, "invalid extent ratio")
        for group, keys, minimum in (("areas", AREAS, 3), ("lines", LINES, 2)):
            _fields(chart[group], keys)
            for shapes in chart[group].values():
                for vertices in _list(shapes, 1024):
                    budget -= len(_list(vertices, 60000, minimum))
                    _require(budget >= 0, "too many vertices")
                    # Coastlines and streets continue past the projection window.
                    for p in vertices:
                        _pair(p, width, height, 10000)
                    _require(len(set(map(tuple, vertices))) >= minimum, "degenerate geometry")
        _fields(chart["points"], POINTS)
        for points in chart["points"].values():
            for p in _list(points, 500):
                _pair(p, width, height)
        for label in _list(chart["labels"], 300):
            _fields(label, ("kind", "at", "bearing", "text"))
            _require(label["kind"] in LABELS, "unknown label kind")
            _text(label["text"], 180)
            _pair(label["at"], width, height)
            _number(label["bearing"], -180, 180)
        for kind in ("planes", "turns"):
            for heading in _list(chart[kind], 40):
                _fields(heading, ("at", "bearing"))
                _pair(heading["at"], width, height)
                _number(heading["bearing"], -180, 180)
        for stop in _list(chart["stops"], 99):
            _fields(stop, ("at", "name"))
            _pair(stop["at"], width, height)
            _text(stop["name"], 160)
        _require(chart["labels"] or chart["stops"], "figure has no labels")
        _require(any(chart["lines"].values()) or any(chart["areas"].values())
                 or any(chart["points"].values()) or chart["stops"], "empty geography")
