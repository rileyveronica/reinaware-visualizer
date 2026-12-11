<script lang="ts">
  let { path, size = 16 }: { path: string; size?: number } = $props()
</script>

<svg class="i" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
  <path d={path} />
</svg>
