// For the window scripts and workers, which are plain browser scripts: the ones the desktop side
// and the tests also require check for module and require before they use them. Node's own types
// declare these for the desktop side and the tests, so only the window and worker configs include this.
declare var module: any;
declare function require(id: string): any;
