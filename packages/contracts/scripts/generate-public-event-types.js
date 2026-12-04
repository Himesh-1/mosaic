const fs = require("node:fs");
const path = require("node:path");
const prettier = require("prettier");

const packageRoot = path.resolve(__dirname, "..");
const schemaPath = path.join(packageRoot, "openapi.json");
const outputPath = path.join(packageRoot, "src", "publicEvents.generated.ts");
const openapi = JSON.parse(fs.readFileSync(schemaPath, "utf8"));
const schemas = openapi.components.schemas;

function schemaType(schema) {
  if (schema.$ref) return schema.$ref.split("/").at(-1);
  if (Object.prototype.hasOwnProperty.call(schema, "const"))
    return JSON.stringify(schema.const);
  if (schema.enum)
    return schema.enum.map((value) => JSON.stringify(value)).join(" | ");
  if (schema.anyOf || schema.oneOf) {
    return [...new Set((schema.anyOf || schema.oneOf).map(schemaType))].join(
      " | ",
    );
  }
  if (schema.allOf) return schema.allOf.map(schemaType).join(" & ");
  if (schema.type === "array") {
    const item = schemaType(schema.items || {});
    return item.includes(" | ") ? `(${item})[]` : `${item}[]`;
  }
  if (schema.type === "string") return "string";
  if (schema.type === "integer" || schema.type === "number") return "number";
  if (schema.type === "boolean") return "boolean";
  if (schema.type === "null") return "null";
  if (schema.type === "object") return "Record<string, unknown>";
  return "unknown";
}

function interfaceFromSchema(name, schema) {
  const properties = schema.properties || {};
  const required = new Set(schema.required || []);
  const fields = Object.entries(properties).map(([field, property]) => {
    const optional = required.has(field) ? "" : "?";
    return `  ${field}${optional}: ${schemaType(property)};`;
  });
  return `export interface ${name} {\n${fields.join("\n")}\n}`;
}

const generatedNames = [
  "CreatePublicEventRequest",
  "UpdatePublicEventRequest",
  "PublicEventResponse",
  "OrganizerEventResponse",
  "PublicEventListResponse",
  "OrganizerEventListResponse",
  "EventRegistrationResponse",
  "OrganizerRegistrationItem",
  "RegistrationCounts",
  "OrganizerRegistrationListResponse",
  "MyRegistrationItem",
  "MyRegistrationListResponse",
  "CreateTicketTypeRequest",
  "UpdateTicketTypeRequest",
  "TicketTypeResponse",
  "TicketTypeListResponse",
  "TicketOrderLineRequest",
  "CreateTicketOrderRequest",
  "TicketOrderItemResponse",
  "IssuedTicketResponse",
  "TicketOrderResponse",
  "TicketOrderListResponse",
  "MyTicketResponse",
  "MyTicketListResponse",
  "OrganizerTicketItem",
  "OrganizerTicketListResponse",
  "TicketTypeSalesSummary",
  "TicketingSummaryResponse",
  "TicketCredentialRequest",
  "TicketValidationResponse",
  "TicketStatusResponse",
];
const missing = generatedNames.filter((name) => !schemas[name]);
if (missing.length) {
  throw new Error(
    `OpenAPI public Event schemas are missing: ${missing.join(", ")}`,
  );
}

const declarations = generatedNames.map((name) =>
  interfaceFromSchema(name, schemas[name]),
);
const discoveryParameters = openapi.paths["/api/v1/events"].get.parameters
  .filter((parameter) => parameter.in === "query")
  .map((parameter) => {
    const schema = parameter.schema;
    const type = schema.anyOf
      ? schema.anyOf
          .filter((part) => part.type !== "null")
          .map(schemaType)
          .join(" | ")
      : schemaType(schema);
    return `  ${parameter.name}${parameter.required ? "" : "?"}: ${type};`;
  });

const generated = [
  "// Generated from packages/contracts/openapi.json. Do not edit by hand.",
  ...declarations,
  "export type PublicEventFields = CreatePublicEventRequest;",
  "export type OrganizerPublicEventResponse = OrganizerEventResponse;",
  "export type OrganizerPublicEventListResponse = OrganizerEventListResponse;",
  'export type PublicEventStatus = PublicEventResponse["status"];',
  'export type PublicEventVisibility = OrganizerEventResponse["visibility"];',
  'export type PublicEventPublicationStatus = OrganizerEventResponse["publication_status"];',
  'export type EventRegistrationStatus = EventRegistrationResponse["status"];',
  `export interface PublicEventDiscoveryParams {\n${discoveryParameters.join("\n")}\n}`,
  "",
].join("\n\n");

prettier
  .format(generated, { parser: "typescript" })
  .then((formatted) => {
    fs.writeFileSync(outputPath, formatted, "utf8");
    console.log(
      `Generated public Event TypeScript contracts at ${path.relative(packageRoot, outputPath)}`,
    );
  })
  .catch((error) => {
    console.error("Could not format generated public Event contracts.", error);
    process.exitCode = 1;
  });
