declare module 'google-robotstxt-parser' {
  export class RobotsMatcher {
    allowedByRobots(robotsBody: string, userAgents: string[], url: string): boolean;
    oneAgentAllowedByRobots(robotsBody: string, userAgent: string, url: string): boolean;
    disallow(): boolean;
    disallowIgnoreGlobal(): boolean;
    everSeenSpecificAgent(): boolean;
    matchingLine(): number;
  }

  export class RobotsParseHandler {
    handleRobotsStart(): void;
    handleRobotsEnd(): void;
    handleUserAgent(lineNum: number, value: string): void;
    handleAllow(lineNum: number, value: string): void;
    handleDisallow(lineNum: number, value: string): void;
    handleSitemap(lineNum: number, value: string): void;
    handleUnknownAction(lineNum: number, action: string, value: string): void;
    reportLineMetadata(lineNum: number, metadata: unknown): void;
  }

  export function parseRobotsTxt(robotsBody: string, handler: RobotsParseHandler): void;
  export function getPathParamsQuery(url: string): string;
  export function maybeEscapePattern(src: string): string;
  export const KeyType: Readonly<Record<string, number>>;
}
