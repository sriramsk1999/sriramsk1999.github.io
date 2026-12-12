---
title: 'Élisabeth at 6 o’clock'
date: 2026-12-10
permalink: /posts/2026/12/elisabeth-at-6/
tags:
  - rendering
  - computer graphics
  - cmu
---

My entry for the rendering competition in CMU's 15-668 (Physics-Based Rendering): a sunlit room, a chalice of wine, and a secret revealed at sunset!

<figure>
  <video src="/images/elisabeth-at-6/elisabeth-at-6.mp4" poster="/images/elisabeth-at-6/poster.jpg" autoplay loop muted playsinline style="width: 100%; margin-bottom: 1em;"></video>
  <figcaption>“Élisabeth at 6 o’clock”. As the sun sets, its light turns red on the way through the atmosphere and the beam sweeps across the room, through the wine on the table, until the portrait on the wall is lit by sunlight bouncing off the mirror on the left.</figcaption>
</figure>

> Stand by the grey stone when the thrush knocks, and the setting sun with the last light of Durin's Day will shine upon the key-hole.
>
> -J.R.R. Tolkien, *The Hobbit*

## The Setup

I took [15-668: Physics-Based Rendering](https://imaging.cs.cmu.edu/15-468/) in the spring of this year and won the Art Award for its rendering competition! For the project, I extended the course's renderer (built on DIRT, the Dartmouth Introductory Ray Tracer) with three features in service of the above vision:

- **Chromatic media**: volumes that treat different spectra of light differently.
- **Rayleigh scattering**: the phase function behind what makes the sky blue and sunsets red.
- **Primary Sample Space Metropolis Light Transport (PSSMLT)**: rendering hard-to-find light paths for the cool effects :D

## The Scene

<figure>
  <div class="scene-viewer" id="elisabeth-scene" data-base="/images/elisabeth-at-6/">
    <canvas aria-label="Interactive 3D model of the room"></canvas>
    <div class="scene-viewer__status">Loading the 3D model…</div>
    <div class="scene-viewer__controls">
      <label>Sun elevation <input type="range" min="0" max="55" step="0.5" value="0" aria-label="Sun elevation" aria-valuetext="60°"> <output>60°</output></label>
      <button type="button" data-view="overview">Reset</button>
    </div>
  </div>
  <figcaption>The scene's geometry, modeled to scale: the room, the Rayleigh atmosphere slab (translucent blue), the "sun" and the render camera's frustum inside the room (yellow). Move the slider to set the sun's elevation, and scroll over the room to zoom in.</figcaption>
</figure>

<script type="importmap">
{ "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/"
} }
</script>
<script type="module" src="/assets/js/elisabeth-scene.js"></script>
<script src="/assets/js/compare.js" defer></script>

The scene for this project is constructed so that all features are necessary. It depicts an interior room at sunset, and a 30-frame animation parameterized by the sun's elevation along a 60° to 5° arc:

- **Noon**: The sun is high; the beam falls on the floor inside the window. God rays are visible from the medium present inside the room.
- **Caustics**: As the sun descends, the beam sweeps across the table and light falls on the chalice and decanter. Light refracts through the wine, casting a red chromatic [caustic](https://en.wikipedia.org/wiki/Caustic_%28optics%29) on the table.
- **Portrait**: The beam continues to sweep and catches the dresser mirror, which redirects it onto the back wall. The portrait (Élisabeth Vigée Le Brun's [*Self-Portrait in a Straw Hat*](https://en.wikipedia.org/wiki/Self-Portrait_in_a_Straw_Hat), 1782) is illuminated only via this specular-diffuse path.

The colour shift of the sun depends on the time of day, and that dependence comes from the physics of Rayleigh atmospheric scattering as the "sun" descends, revealing Élisabeth in the evening!

<figure>
  <img src="/images/elisabeth-at-6/final.jpg" alt="A dim room at sunset. Orange light streams through a window on the right, a decanter and a glass of wine sit on a wooden table, and a mirror on a dresser to the left throws light onto a portrait on the back wall.">
  <figcaption>The hero shot.</figcaption>
</figure>

<figure>
  <img src="/images/elisabeth-at-6/self-portrait.jpg" alt="Élisabeth Vigée Le Brun's Self-Portrait in a Straw Hat: a woman in a straw hat with flowers and a feather, holding a palette, against a blue sky." style="width: 45%; margin-left: auto; margin-right: auto;">
  <figcaption style="width: 100%; text-align: center;">Élisabeth Vigée Le Brun's <em>Self-Portrait in a Straw Hat</em>.</figcaption>
</figure>

## Chromatic Media

The default `HomogeneousMedium` in DIRT uses scalar absorption and scattering coefficients $\sigma_a$, $\sigma_s$, which means transmittance is unified across wavelengths. I extended both coefficients to be `Color3f`, treating each channel as a representative of a wavelength band. In the scene file:

```json
"medium": {
    "type": "homogeneous",
    "sigma_a": [0.0005, 0.0001, 0.0005],
    "sigma_s": [0.00025, 0.0003, 0.00025]
}
```

[Beer–Lambert](https://en.wikipedia.org/wiki/Beer%E2%80%93Lambert_law) transmittance is evaluated component-wise:

$$T_r(\lambda) = \exp\left(-\sigma_t(\lambda) \cdot d\right), \qquad \lambda \in \{R, G, B\}$$

For free-flight distance sampling, the majorant is taken as $\max_\lambda \sigma_t(\lambda)$. The resulting sample weight $\sigma_s / \sigma_t$ is itself an RGB triple and propagates through the path throughput, so each channel sees the correct effective scattering probability.

I validated the chromatic medium on a Cornell-box scene with an optically thick isotropic interior. The neutral configuration produces a uniform haze, whereas a modified medium which absorbs less and scatters more along the green channel tints the entire image green.

<figure>
  <div class="compare" style="max-width: 512px; margin-left: auto; margin-right: auto;">
    <img src="/images/elisabeth-at-6/cornell-neutral.jpg" alt="A Cornell box filled with uniform grey fog." data-label="Neutral">
    <img src="/images/elisabeth-at-6/cornell-green.jpg" alt="The same Cornell box filled with green-tinted fog." data-label="Green">
  </div>
  <figcaption>Cornell box with a chromatic isotropic medium (drag to compare). The neutral medium (left) produces a uniform desaturation; the green-tinted variant (right, with σ<sub>a</sub>, σ<sub>s</sub> modified to absorb red/blue and scatter green) tints the image green.</figcaption>
</figure>

In the scene, the wine inside the chalice and decanter is a chromatic absorber ($\sigma_s = 0$, $\sigma_a$ weighted to transmit only red).

## Rayleigh Scattering

[Rayleigh scattering](https://en.wikipedia.org/wiki/Rayleigh_scattering) describes scattering by particles much smaller than the wavelength of light, which is the regime for atmospheric scattering. The angular distribution is

$$p_R(\cos\theta) = \frac{3}{16\pi}\left(1 + \cos^2\theta\right),$$

symmetric in $\cos\theta$ with characteristic forward and backward lobes (light prefers to scatter forward/backward). Wavelength dependence is controlled by the scattering coefficient $\sigma_s(\lambda) \propto \lambda^{-4}$: shorter wavelengths scatter more strongly, and over long horizontal distances (i.e. when the sun is low on the horizon), the effect on transmitted light is a strong red shift.

<figure>
  <img src="/images/elisabeth-at-6/phase-functions.png" alt="Two polar plots. Left: a perfect circle for Henyey-Greenstein with g = 0. Right: a peanut shape for Rayleigh, wider along the horizontal axis.">
  <figcaption>Polar plots of two phase functions. Left: Henyey–Greenstein with g = 0 (isotropic). Right: Rayleigh, with forward and backward lobes of equal magnitude. Wavelength dependence of atmospheric scattering is controlled by σ<sub>s</sub>(λ), using chromatic media.</figcaption>
</figure>

For importance sampling, I followed the closed-form inverse-CDF derivation of [Frisvad (2011)](https://doi.org/10.1364/JOSAA.28.002436). Given two uniform samples $$\xi_1, \xi_2 \in [0, 1]$$, the polar angle is obtained by analytic inversion of the Rayleigh CDF and the azimuth is sampled uniformly:

$$
\begin{aligned}
z &= 2\xi_1 - 1, \\
u &= -\sqrt[3]{2z + \sqrt{4z^2 + 1}}, \\
\cos\theta &= u - 1/u, \\
\sin\theta &= \sqrt{\max(0,\ 1 - \cos^2\theta)}, \\
\phi &= 2\pi\xi_2, \\
\boldsymbol{\omega} &= (\sin\theta\cos\phi,\ \sin\theta\sin\phi,\ \cos\theta).
\end{aligned}
$$

I verified the sampler by drawing $10^5$ samples and comparing density on the analytic pdf. Secondly, I rotated the incident direction and verified that the sampled distribution rotates correspondingly.

<figure>
  <div class="compare" style="max-width: 512px; margin-left: auto; margin-right: auto;">
    <img src="/images/elisabeth-at-6/rayleigh-pdf.png" alt="Two heatmaps of the analytic Rayleigh pdf, the second with the incident direction rotated." data-label="Analytic pdf">
    <img src="/images/elisabeth-at-6/rayleigh-sampled.png" alt="Noisy histograms of sampled directions matching the analytic pdf." data-label="Sampled">
  </div>
  <figcaption>Sampler validation (left: analytic pdf, right: sampled directions). Top: samples drawn by the Frisvad inversion routine reproduce the analytic Rayleigh pdf. Bottom: when the incident direction is rotated, the sampler's orthonormal basis correctly rotates the lobes with it.</figcaption>
</figure>

### An atmosphere in a box

The Rayleigh atmosphere outside the window has to satisfy a few requirements: the "sun" (modeled as a `DiffuseQuad`) should be sufficiently distant for light to scatter through the atmosphere, should be sufficiently large as to be reachable by some sampled paths so that PSSMLT can mutate around them, but also small enough that sharp sunbeams are visible. I tuned the sun's size, the intensity of its emitted light and its distance from the room, and correspondingly modified the atmosphere's parameters to showcase both scattering and caustics.

I use a thin atmosphere ($$\sigma_s \approx [3.5, 6, 11] \times 10^{-4}$$, dimmer in red, brighter in blue) but enclose it in a large slab so that low-elevation rays travel several thousand units before exiting. Skylight brightness scales with density, so a thin atmosphere gives both dim skylight and redshift. The table below shows the approximate horizontal path length through the atmosphere at 4 sun elevations, and the qualitative colour of the transmitted beam.

| Sun elevation | Atmospheric path | Transmitted beam |
| --- | --- | --- |
| 51° (frame 5) | ~560 units | near-white |
| 37° (frame 12) | ~930 units | warm white |
| 26° (frame 18) | ~1500 units | warm gold |
| 14° (frame 24) | ~2900 units | deep orange |

<figure class="half">
  <img src="/images/elisabeth-at-6/frame-05.jpg" alt="Frame 5: a white beam on the floor near the window.">
  <img src="/images/elisabeth-at-6/frame-12.jpg" alt="Frame 12: a warm white beam on the floor, closer to the table.">
  <img src="/images/elisabeth-at-6/frame-18.jpg" alt="Frame 18: a golden beam under and on the table.">
  <img src="/images/elisabeth-at-6/frame-24.jpg" alt="Frame 24: a deep orange beam on the table, with a green glow near the mirror.">
  <figcaption>Selected frames spanning the animation arc (frames 5, 12, 18 and 24). As the sun descends, the atmospheric path length grows, the transmitted beam reddens, and the caustic through the chalice becomes visible.</figcaption>
</figure>

## Primary Sample Space Metropolis Light Transport

The caustics thrown by the decanter and the indirect illumination of the portrait by the mirror are both $L(S+)DE$ paths (**L**ight, one or more **S**pecular vertices, **D**iffuse, **E**ye) whose specular vertices cannot be sampled efficiently by standard next-event estimation (NEE), which connects each bounce directly to a light. A vanilla path tracer finds these paths only via rare BSDF samples, and they render as fireflies.

[Metropolis Light Transport](https://graphics.stanford.edu/papers/veach_thesis/) (Veach, 1997) runs a Markov chain over full light transport paths: once a high-contribution path is found, local mutations explore its neighbourhood. However, path-space mutation requires non-trivial effort to implement correctly. [Kelemen et al. (2002)](https://doi.org/10.1111/1467-8659.00703) avoid this complexity by instead mutating in primary sample space (PSS), the random numbers $$\mathbf{u} \in [0, 1]^n$$ consumed by the underlying integrator. The Metropolis–Hastings acceptance ratio is given by:

$$\alpha(\mathbf{u} \to \mathbf{u}') = \min\left(1, \frac{f(\mathbf{u}')}{f(\mathbf{u})}\right)$$

which is independent of how the underlying path was constructed. Thus, I've only replaced the standard sampler with the PSSMLT sampler and can swap in any integrator (path tracing, bidirectional path tracing etc.). The algorithm (simplified):

```
initialize u in [0,1]^n
loop:
    u' = mutate(u)
    a  = min(1, f(u') / f(u))
    if random() < a:
        u = u'
    splat f(u) to the image
```

I have followed Kelemen et al. in my implementation: the average image brightness is first estimated from $10^5$ independent paths, then a single Markov chain mutates $\mathbf{u}$, either resampling all coordinates ("large step", with probability 0.3) or perturbing each one slightly, and splats both the old and new sample at every step.

I validated PSSMLT against the vanilla volumetric path tracer with NEE on a specular-caustic stress test. At equal samples, the path tracer produces an image dominated by fireflies, whereas PSSMLT mutates around the found paths and produces coherent caustics.

<figure>
  <div class="compare">
    <img src="/images/elisabeth-at-6/cube-nee.png" alt="A room with a glass cube rendered with path tracing, covered in coloured speckles." data-label="NEE">
    <img src="/images/elisabeth-at-6/cube-pssmlt.png" alt="The same room rendered with PSSMLT, with smooth patches of caustic light." data-label="PSSMLT">
  </div>
  <figcaption>Hard specular caustic discovery at equal sample budget. The ceiling caustic from a glass cube appears as fireflies with NEE (left), whereas PSSMLT (right) finds such a path once and mutates around it, producing a coherent caustic.</figcaption>
</figure>

<figure>
  <div class="compare">
    <img src="/images/elisabeth-at-6/scene-nee.jpg" alt="The full scene rendered with path tracing, speckled with bright fireflies." data-label="NEE">
    <img src="/images/elisabeth-at-6/scene-pssmlt.jpg" alt="The full scene rendered with PSSMLT, much cleaner." data-label="PSSMLT">
  </div>
  <figcaption>Full hero scene at equal sample budget; only the sampler differs. With NEE (left), the image is dominated by fireflies, whereas PSSMLT (right) produces far fewer.</figcaption>
</figure>

<figure>
  <div class="compare">
    <img src="/images/elisabeth-at-6/chalice-nee.png" alt="Close-up of the chalice and decanter with path tracing: heavy speckle noise." data-label="NEE">
    <img src="/images/elisabeth-at-6/chalice-pssmlt.png" alt="Close-up of the chalice and decanter with PSSMLT: much less noise, with a red caustic visible." data-label="PSSMLT">
    <img src="/images/elisabeth-at-6/chalice-oidn.png" alt="Close-up of the chalice and decanter with PSSMLT and denoising: clean." data-label="+ OIDN">
  </div>
  <div class="compare" style="max-width: 420px; margin-left: auto; margin-right: auto;">
    <img src="/images/elisabeth-at-6/portrait-nee.png" alt="Close-up of the portrait with path tracing: barely visible through the speckles." data-label="NEE">
    <img src="/images/elisabeth-at-6/portrait-pssmlt.png" alt="Close-up of the portrait with PSSMLT: clearly visible." data-label="PSSMLT">
    <img src="/images/elisabeth-at-6/portrait-oidn.png" alt="Close-up of the portrait with PSSMLT and denoising: clean." data-label="+ OIDN">
  </div>
  <figcaption>Region crops on the chalice caustic (LSSDE) and the mirror-reveal portrait (LSDE). Left to right: NEE, PSSMLT, and PSSMLT + OIDN (the published version).</figcaption>
</figure>

<figure>
  <img src="/images/elisabeth-at-6/pssmlt-convergence.png" alt="A 2 by 2 grid of increasingly clean renders of the room. The first two are covered in clumpy, streaky noise.">
  <figcaption>PSSMLT at 10, 20, 1024 and 2048 samples per pixel (low resolution).</figcaption>
</figure>

The chalice and decanter are octagonal prisms with 8 flat faces rather than a more intricate object. I found very strong fireflies with more complex objects such as spheres that did not go away even with large numbers of samples, due to large changes in path space from small perturbations in primary sample space.

<figure>
  <div class="compare">
    <img src="/images/elisabeth-at-6/sphere-nee.png" alt="A room with a glass sphere rendered with path tracing: fine, uniform noise." data-label="NEE">
    <img src="/images/elisabeth-at-6/sphere-pssmlt.png" alt="The same room rendered with PSSMLT: bright clumps of orange and green splotches." data-label="PSSMLT">
  </div>
  <figcaption>The glass sphere scene with NEE (left) and PSSMLT (right).</figcaption>
</figure>

## Post-processing

The renderer outputs 32-bit linear HDR, which then goes through a postprocessing pipeline:

1. **Median-fill outliers**: A 3×3 median filter suppresses residual fireflies and black pixels that survive the chain.
2. **ACES tonemap**: The ACES tonemap ([Narkowicz, 2016](https://knarkowicz.wordpress.com/2016/01/06/aces-filmic-tone-mapping-curve/)) is used to compress the dynamic range while preserving detail.
3. **OIDN denoising**: Intel [Open Image Denoise](https://www.openimagedenoise.org/) removes the Monte-Carlo noise that the median filter cannot address.

<figure>
  <div class="compare" style="max-width: 480px; margin-left: auto; margin-right: auto;">
    <img src="/images/elisabeth-at-6/postproc-1-tonemapped.png" alt="Close-up of the window in the raw render, with scattered black pixels." data-label="ACES">
    <img src="/images/elisabeth-at-6/postproc-2-filled.png" alt="The same close-up after the outlier fill: the black pixels are gone." data-label="+ median">
  </div>
  <figcaption>The render with an ACES tonemap has black pixels and some fireflies (left); applying a median filter removes the black pixels (right).</figcaption>
</figure>

The animation is 30 frames at 1280×720 with 16384 samples per pixel, rendered on a single workstation in approximately 64 wall-clock hours per frame, with all frames rendered in parallel.

## The Next Rendering Competition (?)

I very much enjoyed the course and shooting for the art award in this competition, and thoroughly recommend the course to anyone interested in graphics!
