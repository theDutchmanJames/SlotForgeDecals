// What the window can ask of the desktop side: the object src/preload.cjs exposes as `desktop`.
// preload.cjs is checked against this, so a method added there must be added here too. Answers
// come from ipcMain handlers in src/main.cjs and are typed loosely for now.

export interface DesktopApi {
  queryLibrary(args: any): Promise<any>;
  readDecal(entry: any): Promise<any>;
  saveDecal(data: any): Promise<any>;
  importDecals(data: any): Promise<any>;
  deleteDecal(entry: any): Promise<any>;
  libraryShelves(): Promise<any>;
  /** My cars, sorted by name. */
  listCars(): Promise<SavedCar[]>;
  /** Saves a new car or updates one; resolves to the car as stored. */
  saveCar(car: SavedCar): Promise<SavedCar>;
  deleteCar(id: string): Promise<boolean>;
  markDecal(args: any): Promise<any>;
  decalUsedOn(id: string): Promise<any>;
  exportLibrary(data: any): Promise<any>;
  exportWorkspace(data: any): Promise<any>;
  restoreWorkspace(data: any): Promise<any>;
  load(): Promise<any>;
  save(data: any): Promise<any>;
  listProjects(options?: any): Promise<any>;
  readProject(entry: any, remember?: boolean): Promise<any>;
  projectThumbnail(entry: any): Promise<any>;
  saveProject(data: any): Promise<any>;
  deleteProject(entry: any): Promise<any>;
  importProjects(data: any): Promise<any>;
  exportFile(type: string, name: string, data: any): Promise<any>;
  exportPDF(payload: any): Promise<any>;
  /** Picks a CMYK ICC profile and copies it into the workspace; its file name, or null. */
  chooseProfile(): Promise<string | null>;
  exportCutPackage(payload: any): Promise<any>;
  convert(payload: any): Promise<any>;
  reloadWorkspace(): void;
  storageStats(): Promise<any>;
  completeBackup(): Promise<any>;
  completeRestore(): Promise<any>;
  folder(): Promise<any>;
  updateCheck(action: string, payload?: any): Promise<any>;
  onUpdateChange(callback: () => void): void;
  onClose(callback: (...args: any[]) => void): void;
  closeReady(): void;
}
