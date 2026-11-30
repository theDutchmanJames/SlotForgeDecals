// The workers' own globals: model.ts reads module/require to tell Node from a browser.
declare var module: any;
declare function require(id: string): any;
