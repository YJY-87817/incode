<script setup lang="ts">
interface FooterLink {
  name: string;
  href: string;
}

// 頁尾連結（目前沒有關於我們 / FAQ / 聯絡頁面，預設不顯示；原本是套版作者網站的連結）
withDefaults(defineProps<{ links?: FooterLink[] }>(), {
  links: () => [],
});
</script>
<template>
  <footer class="footer py-2">
    <div class="container">
      <div class="row">
        <div class="col-lg-8 mb-2 mx-auto text-center">
          <a
            v-for="{ name, href } of links"
            :key="name"
            :href="href"
            target="_blank"
            class="text-secondary me-xl-5 me-3 mb-sm-0 mb-2"
          >
            {{ name }}
          </a>
          <p class="mb-0 text-secondary">
            Copyright © {{ new Date().getFullYear() }} Incode.
          </p>
        </div>
        <!-- <div class="col-lg-8 mx-auto text-center mb-4 mt-2">
          <a v-for="{ icon, link } of socials" :key="link" :href="link" target="_blank"
            class="text-secondary me-xl-4 me-4" v-html="icon">
          </a>
        </div> -->
      </div>
    </div>
  </footer>
</template>
