<script setup lang="ts">
import { computed } from 'vue';
import { useThemeVars } from 'naive-ui';

defineOptions({ name: 'AiIcon' });

/**
 * The mark of "问 AI", made of the three things the product is: the wheel of seven spokes of the system logo (Kubernetes) and the AI's spark, on a circle. As an `orb` the circle is
 * filled with the colours of the theme (its main colour, lighter and darker) that turn under a fixed light, with a glow that breathes, the wheel turns slowly, a small light runs
 * around it (the dot of the logo) and the spark in the middle twinkles; it is the mark of every entry of a page and of the windows. As a `spark` it is the two sparks in the main colour
 * of the theme alone, small, beside one item, moving gently and faster when pointed at. The colours are the theme's, so the mark changes with the theme colour chosen and with the dark
 * mode. Under the system setting for less movement the colours and the wheel stand still and the lights go on moving.
 */
withDefaults(defineProps<{ variant?: 'orb' | 'spark'; size?: number }>(), { variant: 'orb', size: 18 });

/** the wheel: seven spokes between the rim and the edge of the circle, as in the logo */
const SPOKES = Array.from({ length: 7 }, (_, i) => (i * 360) / 7);

const vars = useThemeVars();
/** the theme's colours the mark is painted with */
const colors = computed(() => ({
  '--ai-c1': vars.value.primaryColor,
  '--ai-c4': vars.value.primaryColorPressed
}));
</script>

<template>
  <span
    class="ai-icon"
    :class="`is-${variant}`"
    :style="{ width: `${size}px`, height: `${size}px`, ...colors }"
    aria-hidden="true"
    data-ai-icon
  >
    <span v-if="variant === 'orb'" class="ai-icon-glow">
      <span class="ai-icon-shape" />
    </span>
    <span class="ai-icon-art">
      <svg v-if="variant === 'orb'" viewBox="0 0 64 64" width="100%" height="100%">
        <g class="ai-wheel">
          <circle cx="32" cy="32" r="18" class="ai-rim" />
          <path
            v-for="angle in SPOKES"
            :key="angle"
            class="ai-spoke"
            d="M32 7V13.5"
            :transform="`rotate(${angle} 32 32)`"
          />
        </g>
        <g class="ai-orbit">
          <circle cx="32" cy="32" r="18" fill="none" stroke="none" />
          <circle class="ai-dot" cx="32" cy="14" r="3.2" />
        </g>
        <path
          class="ai-spark-large"
          d="M32 20.5c1.7 7.4 4.6 10.3 12 12-7.4 1.7-10.3 4.6-12 12-1.7-7.4-4.6-10.3-12-12 7.4-1.7 10.3-4.6 12-12Z"
        />
        <path
          class="ai-spark-small"
          d="M47 13c.6 2.8 1.7 3.9 4.5 4.5-2.8.6-3.9 1.7-4.5 4.5-.6-2.8-1.7-3.9-4.5-4.5 2.8-.6 3.9-1.7 4.5-4.5Z"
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
/* the glow of the circle: a shadow in the main colour that breathes */
.ai-icon-glow {
  border-radius: 50%;
  animation: ai-glow 2s ease-in-out infinite;
}
/* the circle, with the colours of the theme that turn under a fixed light from the upper left */
.ai-icon-shape {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 50%;
}
.ai-icon-shape::before {
  position: absolute;
  inset: -25%;
  content: '';
  background: conic-gradient(
    from 0deg,
    var(--ai-c1),
    color-mix(in srgb, var(--ai-c1) 58%, #fff),
    var(--ai-c1),
    var(--ai-c4),
    color-mix(in srgb, var(--ai-c1) 80%, #fff),
    var(--ai-c1)
  );
  animation: ai-turn 3s linear infinite;
}
.ai-icon-shape::after {
  position: absolute;
  inset: 0;
  content: '';
  background: radial-gradient(circle at 32% 24%, rgba(255, 255, 255, 0.45), rgba(255, 255, 255, 0) 55%);
}
.ai-icon-art svg {
  overflow: visible;
}
.is-orb .ai-rim,
.is-orb .ai-spoke {
  fill: none;
  stroke: rgba(255, 255, 255, 0.9);
  stroke-width: 3;
  stroke-linecap: round;
}
.is-orb .ai-spark-large,
.is-orb .ai-spark-small,
.is-orb .ai-dot {
  fill: #fff;
}
.is-orb .ai-dot {
  filter: drop-shadow(0 0 2px #fff);
}
.ai-wheel,
.ai-orbit {
  transform-box: view-box;
  transform-origin: 50% 50%;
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
/* beside one item: the two sparks in the colours of the theme, which move all the time (gently) and faster when pointed at */
.is-spark .ai-spark-large {
  fill: var(--ai-c1);
  animation: ai-breathe 2.6s ease-in-out infinite;
}
.is-spark .ai-spark-small {
  fill: var(--ai-c4);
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
    box-shadow: 0 0 1px color-mix(in srgb, var(--ai-c1) 40%, transparent);
  }
  50% {
    box-shadow: 0 0 7px 1px color-mix(in srgb, var(--ai-c1) 85%, transparent);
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
