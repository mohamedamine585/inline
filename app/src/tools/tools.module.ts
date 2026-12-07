import { DynamicModule, Module } from '@nestjs/common';
import type { InjectionToken, Provider, Type } from '@nestjs/common';
import { CreateActivityDiagramTool } from './create-activity-diagram.tool';
import { CreateClassDiagramTool } from './create-class-diagram.tool';
import { ListDiagramsTool } from './list-diagrams.tool';
import { ListVersionsTool } from './list-versions.tool';
import { PickVersionTool } from './pick-version.tool';
import { ScriptsDataService } from './scripts-data.service';
import { ToolRegistryService } from './tool-registry.service';
import { GENERATE_TOOLS, type GenerateTool } from './tool.types';

export interface ToolsModuleOptions {
  /**
   * Whether to register the built-in diagram/version tools.
   * Defaults to `true`; set `false` to expose only your own tools.
   */
  includeBuiltins?: boolean;
  /**
   * Extra tools to make available alongside (or instead of) the built-ins:
   * tool classes, or providers for them (`useClass` / `useValue` /
   * `useFactory` / `useExisting`). Registration order is declaration order.
   */
  tools?: ReadonlyArray<Type<GenerateTool> | Provider>;
}

const BUILTIN_TOOLS: Array<Type<GenerateTool>> = [
  CreateClassDiagramTool,
  CreateActivityDiagramTool,
  ListDiagramsTool,
  ListVersionsTool,
  PickVersionTool,
];

/** Normalizes one `tools` entry to the token the registry collects it by. */
function asToolProvider(tool: Type<GenerateTool> | Provider): {
  token: InjectionToken;
  provider: Provider;
} {
  if (typeof tool === 'function') {
    return { token: tool, provider: tool };
  }
  if (
    'useClass' in tool ||
    'useValue' in tool ||
    'useFactory' in tool ||
    'useExisting' in tool
  ) {
    return { token: tool.provide, provider: tool };
  }
  throw new Error(
    'ToolsModule tools entries must be a tool class or a provider with useClass, useValue, useFactory, or useExisting.',
  );
}

/**
 * Pluggable tool set for diagram generation.
 *
 * Register it once in the consuming feature module — built-ins only:
 *
 * ```ts
 * imports: [ToolsModule.forRoot()]
 * ```
 *
 * …or plug in your own tools (and optionally drop the built-ins):
 *
 * ```ts
 * imports: [
 *   ToolsModule.forRoot({
 *     includeBuiltins: false,
 *     tools: [MyCustomTool],
 *   }),
 * ]
 * ```
 *
 * Consumers inject only {@link ToolRegistryService}; adding, removing, or
 * swapping a tool never touches the consumer.
 */
@Module({})
export class ToolsModule {
  static forRoot(options: ToolsModuleOptions = {}): DynamicModule {
    const entries = [
      ...(options.includeBuiltins === false ? [] : BUILTIN_TOOLS),
      ...(options.tools ?? []),
    ].map(asToolProvider);

    return {
      module: ToolsModule,
      providers: [
        ...entries.map(({ provider }) => provider),
        // Built-in tools execute their SQL through ScriptsDataService;
        // custom-only registrations don't need it (or DatabaseService).
        ...(options.includeBuiltins === false ? [] : [ScriptsDataService]),
        {
          // Nest has no multi-providers: collect each tool's own token
          // into the GENERATE_TOOLS array the registry injects.
          provide: GENERATE_TOOLS,
          useFactory: (...tools: GenerateTool[]) => tools,
          inject: entries.map(({ token }) => token),
        },
        ToolRegistryService,
      ],
      exports: [ToolRegistryService],
    };
  }
}
