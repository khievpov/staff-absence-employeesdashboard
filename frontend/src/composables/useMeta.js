import { ref } from 'vue';
import { api } from '../api/client';

// Lookup lists (departments, types, statuses, rules) loaded once from the API.
const meta = ref(null);
let loading = null;

export function useMeta() {
  if (!meta.value && !loading) {
    loading = api.meta().then((m) => { meta.value = m; }).catch(() => { loading = null; });
  }
  return meta;
}
