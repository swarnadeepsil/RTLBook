from app.services.port_parser import PortInfo
from app.services.random_test_generator import generate_test_vectors


def test_unsigned_bounds():
    port = PortInfo(name="a", direction="input", width=4, signed=False)
    vectors = generate_test_vectors([port], 200, seed=1)
    values = [v["a"] for v in vectors]
    assert min(values) >= 0
    assert max(values) <= 15
    # with 200 draws over a 16-value range, expect to see the full range
    assert set(values) == set(range(16))


def test_signed_bounds():
    port = PortInfo(name="a", direction="input", width=8, signed=True)
    vectors = generate_test_vectors([port], 500, seed=2)
    values = [v["a"] for v in vectors]
    assert min(values) >= -128
    assert max(values) <= 127
    assert any(v < 0 for v in values)  # negative values must actually occur


def test_one_bit_only_0_or_1():
    port = PortInfo(name="clk_like", direction="input", width=1, signed=False)
    vectors = generate_test_vectors([port], 50, seed=3)
    assert set(v["clk_like"] for v in vectors) <= {0, 1}


def test_reproducible_with_same_seed():
    ports = [
        PortInfo(name="a", direction="input", width=8, signed=False),
        PortInfo(name="b", direction="input", width=8, signed=False),
    ]
    v1 = generate_test_vectors(ports, 10, seed=12345)
    v2 = generate_test_vectors(ports, 10, seed=12345)
    assert v1 == v2


def test_different_seeds_produce_different_sequences():
    ports = [PortInfo(name="a", direction="input", width=16, signed=False)]
    v1 = generate_test_vectors(ports, 20, seed=1)
    v2 = generate_test_vectors(ports, 20, seed=2)
    assert v1 != v2


def test_multiple_inputs_each_get_own_values():
    ports = [
        PortInfo(name="a", direction="input", width=4, signed=False),
        PortInfo(name="b", direction="input", width=4, signed=False),
        PortInfo(name="opcode", direction="input", width=3, signed=False),
    ]
    vectors = generate_test_vectors(ports, 5, seed=9)
    for v in vectors:
        assert set(v.keys()) == {"a", "b", "opcode"}
