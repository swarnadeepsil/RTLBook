"""
Random test vector generation (Auto Random Testing feature).

Pure Python, deterministic given a seed - generates INPUT VALUES only.
Never computes expected outputs: that would mean re-implementing the
design's behavior in Python, which the feature explicitly forbids
("Python may generate the input values and parse results, but must not
replace RTL simulation").
"""
import random
from typing import Dict, List

from app.services.port_parser import PortInfo


def random_value_for_port(port: PortInfo, rng: random.Random) -> int:
    if port.width == 1:
        return rng.randint(0, 1)
    if port.signed:
        low = -(2 ** (port.width - 1))
        high = 2 ** (port.width - 1) - 1
        return rng.randint(low, high)
    return rng.randint(0, 2**port.width - 1)


def generate_test_vectors(
    input_ports: List[PortInfo], count: int, seed: int
) -> List[Dict[str, int]]:
    """Returns `count` vectors, each a {portName: value} dict. Draw order
    is fixed (outer loop over tests, inner loop over ports in their
    declared order) using one shared `random.Random(seed)` instance, so
    the same seed always reproduces the same sequence - this exact order
    is the reproducibility contract, and is covered by a dedicated test."""
    rng = random.Random(seed)
    vectors: List[Dict[str, int]] = []
    for _ in range(count):
        vector = {port.name: random_value_for_port(port, rng) for port in input_ports}
        vectors.append(vector)
    return vectors
