import { cleanup } from "@testing-library/react";
import { afterEach, beforeAll } from "vitest";
import { loadDynamicParts } from "../src/catalog/later.js";

// What the provider preloads as it mounts is here before a test draws, as it is for a reader.
beforeAll(() => loadDynamicParts());
afterEach(() => cleanup());
