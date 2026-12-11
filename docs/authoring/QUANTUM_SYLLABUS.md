# Quantum: from 1900 to Today — syllabus

Requested by the Founder on 2026-12-07: a topic on quantum, not only computing, from the beginning (history and
foundations) to current achievements, with detailed diagrams and animations. Standing preferences apply: easier
and wider (reading aids), step-by-step explanations, freely readable sources only, every fact checked.

Reader: high-school physics and mathematics. Maths beyond that is in optional `details.math` folds.
Labs: Python ≥ 3.12 + numpy 2.5.5 (PyPI, checked 2026-12-07); outputs are real runs.

| Phase | Title | Core content | Derived step by step (details.math) | Status |
|---|---|---|---|---|
| lab-setup | Lab Setup | venv, complex numbers, trapezoid convergence, exact SI constants | — | published |
| 0 | The Crises of Classical Physics | black body and Planck, photoelectric effect and Einstein, Rutherford atom collapse, Bohr levels | mode count 8πf²/c³; Planck mean energy; Larmor → dr/dt → collapse time; Bohr levels from L = nħ | published |
| 1 | Wave–Particle Duality | photon momentum, de Broglie, Davisson–Germer, single-electron double slit, which-path information and complementarity | photon p = h/λ; 2πr = nλ → L = nħ; λ = h/√(2meV); two-slit intensity 4I₀cos²(πdx/λL) from adding two real waves (the single-slit envelope is borrowed and checked numerically in Lab B) | published |
| 2 | The Maths Toolkit | complex numbers and phase, vectors and inner products, matrices and eigenvalues, probability and expectation values; numpy practice for each | product rule (lengths multiply, angles add); Euler formula from the limit of (1 + iθ/n)ⁿ; components as inner products and Σ\|cₖ\|² = 1; eigenvalues of a 2×2 Hermitian matrix, why they are real and the eigenvectors orthogonal; ⟨A⟩ = ⟨ψ\|A\|ψ⟩; the σ/√N of an average | published |
| 3 | The Wave Function & Schrödinger’s Equation | matrix and wave mechanics, the Born rule, the Schrödinger equation, particle in a box, uncertainty, tunnelling, the STM | normalisation and the probability of an interval; Schrödinger equation from plane waves + E = p²/2m + V (the last step named as a postulate); separation of time and why two stationary states sway at (E₂ − E₁)/h; particle in a box, E_n = n²h²/(8mL²); the equation as a finite-difference matrix (N = 2 by hand); Δx·Δp = ħ/2 for a Gaussian packet; tunnelling, e^(−κx) and T ≈ 16(E/U₀)(1 − E/U₀)e^(−2κL), with the exact T borrowed from OpenStax Eq. 7.80 | published |
| 4 | Atoms, Spin & the Periodic Table | the levels and orbitals of hydrogen, Stern–Gerlach and spin, Pauli exclusion and the periodic table, the Dirac equation and antimatter | hydrogen ground state solved from the radial equation (a₀ and E₁ fall out); the radial probability 4r²e^(−2r/a₀)/a₀³ and four numbers from it (peak a₀, mean 1.5a₀, 32% inside a₀, 24% beyond 2a₀); why the nth shell has n² states (2n² with spin); spin along any direction, cos²(θ/2), from the eigenvectors of n·σ; exchange antisymmetry → the exclusion principle; the square root of E² = (pc)² + (mc²)² with 2×2 matrices in one dimension (negative-energy solutions). Borrowed and named: the centrifugal term of the radial equation (Feynman III Eq. 19.46), the spin–statistics link (Feynman III Section 4-1), the 4×4 size of the Dirac matrices (Tong, QFT notes, Section 4.1) | published |
| 5 | Superposition, Measurement & Interpretation | superposition and the Bloch sphere, measurement and collapse, evolution as a rotation, decoherence and the density matrix, the duality relation, what the interpretations agree and disagree on | state ↔ Bloch vector (θ, φ from the two amplitudes; opposite points are orthogonal states); P(±1) = (1 ± n·r)/2 for a measurement along any direction n; evolution in a field as a rotation about the field axis at 2μ_B·B/h; the interference term multiplied by the overlap ⟨E₁\|E₂⟩ of the environment states; the density matrix and its off-diagonal terms (ρ written with the Bloch vector, ρ = ½[[1 + r_z, r_x − i·r_y], [r_x + i·r_y, 1 − r_z]]; losing coherence shrinks the vector into the ball); D² + V² = 1 for a pure environment and ≤ 1 once part of the record is out of reach (the relation Phase 1 states without proof). Borrowed and named: the best odds of telling two states apart, ½(1 + D) (Holevo–Helstrom; Watrous, The Theory of Quantum Information, Theorem 3.4), and Englert’s inequality for unequal beams and mixed states (arXiv:quant-ph/0306057 Eq. (1)) | published |
| 6 | Entanglement & Bell’s Theorem | EPR, Bell, CHSH, Aspect, 2015 loophole-free tests, 2022 Nobel | CHSH bound 2 for local hidden variables; quantum value 2√2 | planned |
| 7 | Quantum Matter & the First Quantum Revolution | bands, transistor, laser, superconductivity, MRI | band gap from two coupled wells → N wells; Einstein A and B coefficients | planned |
| 8 | Quantum Information | qubits, gates, no-cloning, Deutsch, Shor, Grover | no-cloning from linearity; Grover rotation angle; period finding by QFT on a small case | planned |
| 9 | Quantum Computers & Error Correction | hardware routes, surface code, below threshold | 3-qubit repetition code error rate 3p² − 2p³; threshold idea | planned |
| 10 | Quantum Communication & Cryptography | BB84, E91, satellite links, QKD networks, PQC | BB84 25 % error rate under intercept-resend; teleportation algebra | planned |
| 11 | Quantum Sensing & Metrology | clocks, squeezed light in LIGO, NV centres, 2019 SI | Ramsey fringe; standard quantum limit 1/√N vs Heisenberg 1/N | planned |
| 12 | Where Things Stand Today | advantage experiments, progress vs hype, next steps | — | planned |

Each later lesson ships in its own PR. Recent achievements (Phases 8–11) are checked against primary sources on
the day the lesson is written, and dated on the page.

## Depth of explanation (Founder decision, 2026-12-10)

Asked whether the principles are explained in enough detail, the Founder chose to deepen the topic:

1. Phase 0 gains the two derivations it only stated (the mode count, and the Larmor formula to the collapse rate). The Larmor formula itself is quoted from Maxwell theory with its source; “no radiation on a Bohr orbit” stays a postulate, because the old quantum theory has no reason for it.
2. A lesson on mathematical tools (Phase 2) sits between duality and the wave function, so the topic has thirteen lessons.
3. Every later lesson derives at least one core formula from its assumptions to the result in a `details.math` fold (the column above). A step that is borrowed rather than derived is named as borrowed, with a free source.
