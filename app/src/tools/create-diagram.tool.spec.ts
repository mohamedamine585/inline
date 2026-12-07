import type { DatabaseService } from '../database/database.service';
import { CreateActivityDiagramTool } from './create-activity-diagram.tool';
import { CreateClassDiagramTool } from './create-class-diagram.tool';
import { INSERT_SCRIPT_SQL } from './create-diagram.sql';
import { ListDiagramsTool } from './list-diagrams.tool';
import { LIST_DIAGRAMS_SQL } from './list-diagrams.sql';
import { ScriptsDataService } from './scripts-data.service';

describe('create diagram tools', () => {
  it('inserts a class diagram through the shared SQL', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ version: 3 }] });
    const scripts = new ScriptsDataService({
      inline: { query },
    } as unknown as DatabaseService);
    const tool = new CreateClassDiagramTool(scripts);

    await expect(
      tool.execute(
        {
          name: 'create_class_diagram',
          args: { diagramName: 'Order', content: 'meta:\n  inline: 1' },
        },
        { sessionId: 'session-1' },
      ),
    ).resolves.toEqual({
      output: {
        diagram_name: 'class_diagram.inline.yml_V3',
        version: 3,
        diagram_type: 'class',
      },
    });
    expect(query).toHaveBeenCalledWith(INSERT_SCRIPT_SQL, [
      'session-1',
      'class',
      'meta:\n  inline: 1',
      'meta:\n  inline: 1',
    ]);
  });

  it('inserts an activity diagram through the shared SQL', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ version: 1 }] });
    const scripts = new ScriptsDataService({
      inline: { query },
    } as unknown as DatabaseService);
    const tool = new CreateActivityDiagramTool(scripts);

    await expect(
      tool.execute(
        {
          name: 'create_activity_diagram',
          args: { diagramName: 'Flow', content: 'meta:\n  inline: 1' },
        },
        { sessionId: 'session-1' },
      ),
    ).resolves.toMatchObject({
      output: { diagram_type: 'activity', version: 1 },
    });
    expect(query).toHaveBeenCalledWith(INSERT_SCRIPT_SQL, [
      'session-1',
      'activity',
      'meta:\n  inline: 1',
      'meta:\n  inline: 1',
    ]);
  });

  it('rejects non-string arguments without touching the database', async () => {
    const query = vi.fn();
    const scripts = new ScriptsDataService({
      inline: { query },
    } as unknown as DatabaseService);
    const tool = new CreateClassDiagramTool(scripts);

    await expect(
      tool.execute(
        { name: 'create_class_diagram', args: { diagramName: 1 } },
        { sessionId: 'session-1' },
      ),
    ).resolves.toEqual({
      error: 'diagramName and content must be strings.',
    });
    expect(query).not.toHaveBeenCalled();
  });
});

describe('ListDiagramsTool', () => {
  it('loads diagrams through its SQL file', async () => {
    const query = vi.fn().mockResolvedValue({
      rows: [
        {
          diagram_name: 'orders',
          version: 2,
          diagram_type: 'class',
          prompt: 'Orders',
          created_at: new Date('2026-01-01T00:00:00.000Z'),
        },
      ],
    });
    const scripts = new ScriptsDataService({
      inline: { query },
    } as unknown as DatabaseService);
    const tool = new ListDiagramsTool(scripts);

    await expect(
      tool.execute({ name: 'list_diagrams' }, { sessionId: 'session-1' }),
    ).resolves.toMatchObject({
      output: { diagrams: [{ diagram_name: 'orders', version: 2 }] },
    });
    expect(query).toHaveBeenCalledWith(LIST_DIAGRAMS_SQL, ['session-1']);
  });
});
