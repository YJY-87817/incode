import { computed, onMounted, onUnmounted, ref } from "vue";

export function useWindowsWidth() {
  const windowWidth = ref(window.innerWidth);

  const onWidthChange = () => (windowWidth.value = window.innerWidth);
  onMounted(() => window.addEventListener("resize", onWidthChange));
  onUnmounted(() => window.removeEventListener("resize", onWidthChange));

  const type = computed<"mobile" | "desktop">(() =>
    windowWidth.value < 992 ? "mobile" : "desktop",
  );

  const width = computed(() => {
    return windowWidth.value;
  });
  return { width, type };
}
