import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { INSERT_SCRIPT_SQL } from './create-diagram.sql';
import { LIST_DIAGRAMS_SQL, type DiagramSummaryRow } from './list-diagrams.sql';
import {
  LIST_VERSIONS_SQL,
  type ScriptVersionSummaryRow,
} from './list-versions.sql';
import { PICK_VERSION_SQL, type ScriptVersionRow } from './pick-version.sql';

/** Executes the tools' SQL files against the scripts table. */
@Injectable()
export class ScriptsDataService {
  constructor(private readonly database: DatabaseService) {}

  async insertScript(input: {
    sessionId: string;
    diagramType: 'class' | 'activity';
    prompt: string;
    source: string;
  }): Promise<number | undefined> {
    const result = await this.database.inline.query<{ version: number }>(
      INSERT_SCRIPT_SQL,
      [input.sessionId, input.diagramType, input.prompt, input.source],
    );
    return result.rows[0]?.version;
  }

  async listDiagrams(sessionId: string): Promise<DiagramSummaryRow[]> {
    const result = await this.database.inline.query<DiagramSummaryRow>(
      LIST_DIAGRAMS_SQL,
      [sessionId],
    );
    return result.rows;
  }

  async listVersions(sessionId: string): Promise<ScriptVersionSummaryRow[]> {
    const result = await this.database.inline.query<ScriptVersionSummaryRow>(
      LIST_VERSIONS_SQL,
      [sessionId],
    );
    return result.rows;
  }

  async pickVersion(
    sessionId: string,
    version: number,
  ): Promise<ScriptVersionRow | undefined> {
    const result = await this.database.inline.query<ScriptVersionRow>(
      PICK_VERSION_SQL,
      [sessionId, version],
    );
    return result.rows[0];
  }
}
