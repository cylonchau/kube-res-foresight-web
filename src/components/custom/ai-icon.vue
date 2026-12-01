<script setup lang="ts">
defineOptions({ name: 'AiIcon' });

/**
 * The mark of "问 AI": a large and a small four-pointed spark. As an `orb` it sits on a sphere of slowly turning colours, for the entries of a page or a
 * window; as a `spark` it is the two sparks in colour alone, small and still, beside one item, and takes the sphere's movement on hover. The movement stops
 * for a reader who asked the system for less of it.
 */
withDefaults(defineProps<{ variant?: 'orb' | 'spark'; size?: number }>(), { variant: 'orb', size: 18 });
</script>

<template>
  <span
    class="ai-icon"
    :class="`is-${variant}`"
    :style="{ width: `${size}px`, height: `${size}px` }"
    aria-hidden="true"
    data-ai-icon
  >
    <span v-if="variant === 'orb'" class="ai-icon-sphere" />
    <span class="ai-icon-sparks">
      <svg viewBox="0 0 24 24" width="100%" height="100%">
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
.ai-icon-sphere,
.ai-icon-sparks {
  position: absolute;
  inset: 0;
}
/* the sphere: turning colours under a fixed light from the upper left */
.ai-icon-sphere {
  overflow: hidden;
  border-radius: 50%;
  box-shadow: 0 0 6px rgba(109, 93, 252, 0.55);
}
.ai-icon-sphere::before {
  position: absolute;
  inset: -20%;
  content: '';
  background: conic-gradient(from 0deg, #6d5dfc, #2f7bff, #12c2e9, #7c5cff, #d946ef, #6d5dfc);
  animation: ai-turn 6s linear infinite;
}
.ai-icon-sphere::after {
  position: absolute;
  inset: 0;
  content: '';
  background: radial-gradient(circle at 32% 26%, rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0) 52%);
}
.is-orb .ai-icon-sparks {
  inset: 8%;
  fill: #fff;
}
.ai-spark-large,
.ai-spark-small {
  transform-box: fill-box;
  transform-origin: center;
}
.is-orb .ai-spark-small {
  animation: ai-twinkle 2.4s ease-in-out infinite;
}
.is-orb .ai-spark-large {
  animation: ai-breathe 3.6s ease-in-out infinite;
}
/* beside one item: the two sparks, coloured, still until pointed at */
.is-spark .ai-spark-large {
  fill: #6d5dfc;
}
.is-spark .ai-spark-small {
  fill: #12a8d9;
}
.is-spark:hover .ai-spark-small {
  animation: ai-twinkle 1.2s ease-in-out infinite;
}
.is-spark:hover .ai-spark-large {
  animation: ai-breathe 1.2s ease-in-out infinite;
}
@keyframes ai-turn {
  to {
    transform: rotate(360deg);
  }
}
@keyframes ai-twinkle {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.35;
    transform: scale(0.6);
  }
}
@keyframes ai-breathe {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.08);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ai-icon * {
    animation: none !important;
  }
  .ai-icon-sphere::before {
    animation: none;
  }
}
</style>
