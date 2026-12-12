import type { ToolDef } from "../types";
import { humanAskTool } from "./human";
import { memorySearchTool, memoryWriteTool } from "./memory";
import {
  createOutputSaveDraftTool,
  outputPublishTool,
  type DraftValidator,
} from "./output";
import { scholarResolveDoiTool, scholarSearchTool } from "./scholar";
import { sourceAddTool, sourceListTool } from "./source";
import { webFetchTool } from "./web";

/** The full initial tool catalog (spec section 8.4). */
export function createBuiltinTools(validateDraft?: DraftValidator): ToolDef[] {
  return [
    scholarSearchTool,
    scholarResolveDoiTool,
    webFetchTool,
    sourceAddTool,
    sourceListTool,
    memorySearchTool,
    memoryWriteTool,
    createOutputSaveDraftTool(validateDraft),
    humanAskTool,
    outputPublishTool,
  ];
}
