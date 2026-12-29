<script lang="ts">
  import type { Topic } from '../contracts/base.ts';

  // Çizimler süs; renkleri temaya göre değişmez, bu yüzden SVG'nin içinde durur.
  const { topic }: { topic: Topic } = $props();
  const INK = '#15211B';
</script>

<svg viewBox="0 0 360 260" aria-hidden="true" focusable="false">
  {#if topic === 'message'}
    <path d="M40 112 180 20l140 92v148H40Z" fill="#E39A00" />
    <path d="M78 46h204v150H78Z" fill="#FFFFFF" />
    <path d="M104 78h108M104 104h152M104 130h84" stroke={INK} stroke-width="9" stroke-linecap="round" />
    <circle cx="246" cy="78" r="15" fill="#F4477F" />
    <path d="M40 112l140 92 140-92v148H40Z" fill="#FFE08A" />
    <path d="M40 260l112-74 28 18 28-18 112 74Z" fill="#FFF1C4" />
  {:else if topic === 'learn'}
    <path d="M120 92 214 226H26Z" fill="#FFD9A0" />
    <path d="M252 226V120c0-14-6-26-18-34l-50-32" fill="none" stroke={INK} stroke-width="11" stroke-linecap="round" />
    <path d="M206 226h92" stroke={INK} stroke-width="11" stroke-linecap="round" />
    <circle cx="234" cy="86" r="10" fill="#FFFFFF" />
    <path d="M172 36c20 11 27 35 18 55l-6 12-108-56 6-10c17-23 57-22 90-1Z" fill="#7A1230" />
    <path d="M112 70c-4 11 0 22 10 27s22 1 27-8Z" fill="#FFFFFF" />
    <path d="M20 208c36-14 72-14 100 6 28-20 64-20 100-6v46c-36-12-72-12-100 6-28-18-64-18-100-6Z" fill="#FFFFFF" />
    <path d="M120 214v44M40 222c20-6 42-5 60 4M140 226c18-9 40-10 60-4" stroke={INK} stroke-width="6" stroke-linecap="round" fill="none" />
  {:else if topic === 'plan'}
    <path d="M66 118a92 92 0 0 1 184 0Z" fill="#FFC22E" />
    <path d="M112 118a46 92 0 0 1 92 0Z" fill="#FFE08A" />
    <path d="M158 26V14M158 118v104c0 26-38 26-38 0" stroke={INK} stroke-width="10" stroke-linecap="round" fill="none" />
    <path d="M34 40l-12 26M52 8 40 34M288 30l-12 26M314 74l-12 26M270 76l-8 17" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" />
    <rect x="192" y="140" width="146" height="112" rx="16" fill="#0F4B3F" />
    <path d="M236 140v-14c0-10 6-16 16-16h26c10 0 16 6 16 16v14" fill="none" stroke="#0F4B3F" stroke-width="12" />
    <path d="M224 140v112M306 140v112" stroke="#FFC22E" stroke-width="10" />
  {:else if topic === 'work'}
    <path d="M46 34h176v220H46Z" fill="#FFFFFF" />
    <path d="M98 18h72v34H98Z" fill="#FFC22E" />
    <path d="M76 92l10 10 18-20M76 142l10 10 18-20" fill="none" stroke="#3F5EF0" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M124 96h70M124 146h48" stroke={INK} stroke-width="9" stroke-linecap="round" />
    <circle cx="90" cy="200" r="11" fill="none" stroke="#F4477F" stroke-width="9" />
    <path d="M124 200h62" stroke={INK} stroke-width="9" stroke-linecap="round" />
    <path d="M236 168h84v58c0 16-12 28-28 28h-28c-16 0-28-12-28-28Z" fill="#FF7A59" />
    <path d="M320 184h8c26 0 26 40 0 40h-9" fill="none" stroke="#FF7A59" stroke-width="11" />
    <path d="M262 146c-10-14 10-20 0-36M294 146c-10-14 10-20 0-36" fill="none" stroke="#C9D3FF" stroke-width="8" stroke-linecap="round" />
  {:else}
    <rect x="86" y="8" width="150" height="250" rx="26" fill="#FFFFFF" />
    <path d="M140 28h42" stroke={INK} stroke-width="7" stroke-linecap="round" />
    <rect x="106" y="54" width="110" height="28" rx="9" fill="#E9DDE7" />
    <rect x="106" y="94" width="110" height="28" rx="9" fill="#E9DDE7" />
    <rect x="106" y="134" width="110" height="40" rx="9" fill="#E9DDE7" />
    <rect x="106" y="190" width="110" height="42" rx="14" fill="#FFC22E" />
    <path d="M196 204l70 26-30 11-13 28Z" fill="#F4477F" stroke="#4A1240" stroke-width="7" stroke-linejoin="round" />
    <path d="M262 178l22-14M276 202l27-3M240 164l8-24" stroke="#FFA9D4" stroke-width="9" stroke-linecap="round" />
  {/if}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: auto;
  }
</style>
