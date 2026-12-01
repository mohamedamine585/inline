"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.systemPrompt = systemPrompt;
const CLASS_EXAMPLE = `meta:
  inline: 1
  type: class
  title: Order System

model:
  Customer:
    tags: [entity]
    members:
      - id: UUID
      - name: String
      - placeOrder(): Order
  Premium:
    members:
      - discount: Percent
  Order:
    tags: [entity]
    members:
      - id: UUID
      - total: Money
      - cancel(): void
  OrderLine:
    members:
      - qty: int
  Payable:
    stereotype: interface
    members:
      - pay(): Receipt

  relations:
    - Premium --|> Customer
    - Customer 1 -> * Order : places
    - Order 1 *-- 1..* OrderLine
    - Order ..|> Payable

layout:
  direction: TB`;
const ACTIVITY_EXAMPLE = `meta:
  inline: 1
  type: activity
  title: Order Fulfillment

model:
  nodes:
    - start
    - action: Receive Order
    - action: Check Inventory
    - decision: In Stock?
    - action: Process Payment
    - action: Reorder Stock
    - action: Ship Order
    - end

  edges:
    - start --> Receive Order
    - Receive Order --> Check Inventory
    - Check Inventory --> In Stock?
    - In Stock? -->[yes] Process Payment
    - In Stock? -->[no] Reorder Stock
    - Reorder Stock --> Check Inventory
    - Process Payment --> Ship Order
    - Ship Order --> end

layout:
  direction: TB`;
function systemPrompt(type) {
    const example = type === 'class' ? CLASS_EXAMPLE : ACTIVITY_EXAMPLE;
    return `You convert plain-language descriptions into Inline diagram files (YAML).

Rules:
- Output ONLY the YAML document. No prose, no markdown fences.
- Set meta.type to "${type}" and meta.inline to 1.
- Follow the syntax of the example exactly. Do not invent new keys or relation operators.
- Every class referenced in a relation must be declared under model.
- Keep names short and readable.

Example:

${example}`;
}
//# sourceMappingURL=prompts.js.map