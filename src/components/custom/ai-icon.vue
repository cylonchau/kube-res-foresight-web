<script setup lang="ts">
defineOptions({ name: 'AiIcon' });

/**
 * The mark of "问 AI", made of the three things the product is: the heptagon of the system logo (Kubernetes), its wheel of seven spokes, and the AI's spark. As an `orb` the
 * heptagon is filled with colours that turn under a fixed light and a glow that breathes, the wheel turns slowly, a small light runs around it (the dot of the logo) and the
 * spark in the middle twinkles; it is the mark of every entry of a page and of the windows. As a `spark` it is the two sparks of the same colours alone, small, beside one item,
 * moving gently and faster when pointed at. Under the system setting for less movement the colours and the wheel stand still and the lights go on moving.
 */
withDefaults(defineProps<{ variant?: 'orb' | 'spark'; size?: number }>(), { variant: 'orb', size: 18 });

/** the wheel: seven spokes between the rim and the edge of the heptagon, as in the logo */
const SPOKES = Array.from({ length: 7 }, (_, i) => (i * 360) / 7);
</script>

<template>
  <span
    class="ai-icon"
    :class="`is-${variant}`"
    :style="{ width: `${size}px`, height: `${size}px` }"
    aria-hidden="true"
    data-ai-icon
  >
    <span v-if="variant === 'orb'" class="ai-icon-glow">
      <span class="ai-icon-shape" />
    </span>
    <span class="ai-icon-art">
      <svg v-if="variant === 'orb'" viewBox="0 0 64 64" width="100%" height="100%">
        <g class="ai-wheel">
          <circle cx="32" cy="33.5" r="19" class="ai-rim" />
          <path
            v-for="angle in SPOKES"
            :key="angle"
            class="ai-spoke"
            d="M32 7.5V14.5"
            :transform="`rotate(${angle} 32 33.5)`"
          />
        </g>
        <g class="ai-orbit">
          <circle cx="32" cy="33.5" r="19" fill="none" stroke="none" />
          <circle class="ai-dot" cx="32" cy="14.5" r="3.4" />
        </g>
        <path
          class="ai-spark-large"
          d="M32 20.5c1.9 8.2 5.1 11.4 13.3 13.3-8.2 1.9-11.4 5.1-13.3 13.3-1.9-8.2-5.1-11.4-13.3-13.3 8.2-1.9 11.4-5.1 13.3-13.3Z"
        />
        <path
          class="ai-spark-small"
          d="M46.5 14.5c.6 2.8 1.7 3.9 4.5 4.5-2.8.6-3.9 1.7-4.5 4.5-.6-2.8-1.7-3.9-4.5-4.5 2.8-.6 3.9-1.7 4.5-4.5Z"
        />
      </svg>
      <svg v-else viewBox="0 0 24 24" width="100%" height="100%">
        <path
          class="ai-spark-large"
          d="M10 4.2c.9 4.1 2.7 5.9 6.8 6.8-4.1.9-5.9 2.7-6.8 6.8-.9-4.1-2.7-5.9-6.8-6.8 4.1-.9 5.9-2.7 6.8-6.8Z"
        />
        <path
          class="ai-spark-small"
          d="M17.6 2.8c.4 1.9 1.3 2.8 3.2 3.2-1.9.4-2.8 1.3-3.2 3.2-.4-1.9-1.3-2.8-3.2-3.2 1.9-.4 2.8-1.3 3.2-3.2Z"
        />
      </svg>
    </span>
  </span>
</template>

<style scoped>
.ai-icon {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  vertical-align: middle;
}
.ai-icon-glow,
.ai-icon-art {
  position: absolute;
  inset: 0;
}
/* the glow of the heptagon: a shadow that follows its outline and breathes */
.ai-icon-glow {
  animation: ai-glow 2s ease-in-out infinite;
}
/* the heptagon of the logo, with colours that turn under a fixed light from the upper left */
.ai-icon-shape {
  position: absolute;
  inset: 0;
  overflow: hidden;
  clip-path: polygon(50% 0, 86.7% 19.8%, 95.8% 64.1%, 70.3% 100%, 29.7% 100%, 4.2% 64.1%, 13.3% 19.8%);
}
.ai-icon-shape::before {
  position: absolute;
  inset: -25%;
  content: '';
  background: conic-gradient(from 0deg, #326ce5, #2f9bff, #12c2e9, #7c5cff, #b14cf0, #326ce5);
  animation: ai-turn 2.6s linear infinite;
}
.ai-icon-shape::after {
  position: absolute;
  inset: 0;
  content: '';
  background: radial-gradient(circle at 32% 24%, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0) 55%);
}
.ai-icon-art {
  overflow: visible;
}
.ai-icon-art svg {
  overflow: visible;
}
.is-orb .ai-rim,
.is-orb .ai-spoke {
  fill: none;
  stroke: rgba(255, 255, 255, 0.85);
  stroke-width: 3;
  stroke-linecap: round;
}
.is-orb .ai-spoke {
  stroke-width: 3.2;
}
.is-orb .ai-spark-large,
.is-orb .ai-spark-small {
  fill: #fff;
}
.is-orb .ai-dot {
  fill: #8ff4ee;
  filter: drop-shadow(0 0 2px #8ff4ee);
}
.ai-wheel,
.ai-orbit {
  transform-box: view-box;
  transform-origin: 50% 52.3%;
}
.ai-wheel {
  animation: ai-turn 14s linear infinite reverse;
}
.ai-orbit {
  animation: ai-turn 2.8s linear infinite;
}
.ai-spark-large,
.ai-spark-small {
  transform-box: fill-box;
  transform-origin: center;
}
.is-orb .ai-spark-small {
  animation: ai-twinkle 1.4s ease-in-out infinite;
}
.is-orb .ai-spark-large {
  animation: ai-breathe 2.2s ease-in-out infinite;
}
/* beside one item: the two sparks in the colours of the mark, which move all the time (gently) and faster when pointed at */
.is-spark .ai-spark-large {
  fill: #326ce5;
  animation: ai-breathe 2.6s ease-in-out infinite;
}
.is-spark .ai-spark-small {
  fill: #12a8d9;
  animation: ai-twinkle 1.8s ease-in-out infinite;
}
.is-spark:hover .ai-spark-small {
  animation-duration: 0.7s;
}
.is-spark:hover .ai-spark-large {
  animation-duration: 0.9s;
}
@keyframes ai-turn {
  to {
    transform: rotate(360deg);
  }
}
@keyframes ai-glow {
  0%,
  100% {
    filter: drop-shadow(0 0 1px rgba(50, 108, 229, 0.45));
  }
  50% {
    filter: drop-shadow(0 0 4px rgba(79, 140, 255, 0.95));
  }
}
@keyframes ai-twinkle {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.25;
    transform: scale(0.55);
  }
}
@keyframes ai-breathe {
  0%,
  100% {
    transform: scale(1) rotate(0deg);
  }
  50% {
    transform: scale(1.15) rotate(12deg);
  }
}
/* a reader who asked the system for less movement gets the colours and the wheel to stand still; the lights still move (the run of the dot, the fade of the sparks, the breath of the glow) */
@media (prefers-reduced-motion: reduce) {
  .ai-icon-shape::before,
  .ai-wheel {
    animation: none;
  }
  .ai-orbit {
    animation-duration: 6s;
  }
  .ai-spark-large {
    animation: none !important;
  }
  .is-orb .ai-spark-small,
  .is-spark .ai-spark-small {
    animation: ai-fade 1.8s ease-in-out infinite !important;
  }
  @keyframes ai-fade {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.3;
    }
  }
}
</style>
