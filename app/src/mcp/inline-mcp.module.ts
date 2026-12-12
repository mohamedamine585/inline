import { Module } from '@nestjs/common';
import { InlineToolsService } from './inline-tools.service';

/** Registers the Inline MCP tools; `McpModule` discovers them at startup. */
@Module({
  providers: [InlineToolsService],
})
export class InlineMcpModule {}
