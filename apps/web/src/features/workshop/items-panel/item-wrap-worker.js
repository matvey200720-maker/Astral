import { wrapFacts } from "./item-wrap-facts.js";

self.onmessage = ({ data: { id, job } }) => {
  try {
    self.postMessage({ id, result: wrapFacts(job) });
  } catch (thrown) {
    self.postMessage({ id, error: String(thrown?.message || thrown) });
  }
};
