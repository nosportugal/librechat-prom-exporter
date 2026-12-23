import { getConfig } from "../config.js";

interface CountableModel {
  countDocuments(filter: Record<string, never>): PromiseLike<number>;
  estimatedDocumentCount(): PromiseLike<number>;
}

/**
 * Total document count for a collection.
 *
 * Without tenant scoping this reads the collection metadata
 * (`estimatedDocumentCount`, O(1)) instead of `countDocuments({})`, which
 * walks the whole `_id` index: on a 100M-document `messages` collection that
 * is the difference between microseconds and minutes. With `TENANT_ID` set the
 * count must be filtered, so it falls back to `countDocuments`, which the
 * tenant hooks scope.
 */
export async function countAll(model: CountableModel): Promise<number> {
  if (getConfig().TENANT_ID) {
    return model.countDocuments({});
  }
  return model.estimatedDocumentCount();
}
