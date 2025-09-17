import { Dirent } from 'fs';
import { readdir } from 'fs/promises';
import { join, parse } from 'path';

/**
 * A state machine class that dynamically loads states from a specified directory.
 * The class iterates through all files and subfolders in the provided directory.
 * If an entry is a file, it attempts to import it. If an entry is a directory,
 * it looks for an 'index' file or a file with the same name as the folder to import.
 **/
class TVTStateMachine extends EventTarget {
  /**
   * A map to hold the loaded states, where the key is the state name (filename or folder name)
   * and the value is the imported module.
   */
  private states: Map<string, any> = new Map();
  /**
   * A boolean indicating whether the state machine has finished loading all states.
   */
  public ready: boolean = false;
  /**
   * The root path from which to load state files and folders.
   */
  private rootPath: string;
  /**
   * A function used to validate each state.
   */
  private validateState: Function;

  /**
   * Initializes the state machine by dynamically importing state modules.
   * @param {string} rootPath The file path to search for state files and folders.
   */
  constructor(rootPath: string, validateState: Function = ()=>true) {
    super();
    this.rootPath = rootPath;
    this.validateState = validateState;
    this.initialize();
  }

  /**
   * loads the react component associated with the specific state name and module name
   * @param currentState  
   * @param moduleName 
   * @returns 
   */
  public loadFSM(currentState: string = "initial", moduleName: string = "default"): Object {
    if (!this.ready) {
      throw(new Error("States have not yet been loaded."));
    }
    const state = this.states.get(currentState);
    if (!state) {
      throw(new Error(`State "${currentState}" not found in states.`));
    }
    if (!state[moduleName]) {
      throw(new Error(`No module with name "${moduleName}" exists in state "${currentState}".`));
    }
    
    //TODO: wrap module in a proxy to add support for changing states
    return state[moduleName];
  }

  private async initialize(): Promise<void> {
    try {
      console.log(`Starting to load states from: ${this.rootPath}`);
      const entries: Dirent[] = await readdir(this.rootPath, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = join(this.rootPath, entry.name);

        if (entry.isDirectory()) {
          await this.processDirectory(fullPath, entry.name);
        } else {
          await this.processFile(fullPath, entry.name);
        }
      }
      console.log('State loading complete.');
      console.log('Loaded states:', Array.from(this.states.keys()));
      
      this.ready = true;
      // Dispatch the custom 'ready' event
      this.dispatchEvent(new CustomEvent('ready'));

    } catch (error) {
      console.error(`Failed to read directory at '${this.rootPath}':`, error);
    }
  }

  private async processDirectory(dirPath: string, folderName: string): Promise<void> {
    console.log(`Processing directory: ${folderName}`);
    let module: any = null;
    
    // Define an array of possible filenames to try, in order of preference.
    const possibleFilenames = ['index.js', 'index.ts', `${folderName}.js`, `${folderName}.ts`];
    
    for (const fileName of possibleFilenames) {
      const filePath = join(dirPath, fileName);
      module = await this.tryImport(`file://${filePath}`);
      
      // If a module is successfully imported, stop and proceed.
      if (module) {
        break;
      }
    }

    if (module && this.validateState(module)) {
      this.states.set(folderName, module);
      console.log(`Successfully loaded state '${folderName}' from ${this.rootPath}.`);
    } else {
      console.warn(`No valid state file found in folder '${folderName}'.`);
    }
  }

  private async processFile(filePath: string, fileName: string): Promise<void> {
    const fileInfo = parse(fileName);
    const moduleName = fileInfo.name;

    // Only process files with .js or .ts extensions
    if (fileInfo.ext === '.js' || fileInfo.ext === '.ts') {
      console.log(`Processing file: ${fileName}`);
      const module = await this.tryImport(`file://${filePath}`);
      
      if (module && this.validateState(module)) {
        this.states.set(moduleName, module);
        console.log(`Successfully loaded state '${moduleName}' from ${this.rootPath}.`);
      }
    } else {
      console.log(`Skipping file '${fileName}' due to unsupported extension.`);
    }
  }
  
  private async tryImport(modulePath: string): Promise<any> {
    try {
      return await import(modulePath);
    } catch (error) {
        // Silently fail if import is not possible, we will handle this outside.
      return null;
    }
  }

  /**
   * Retrieves a loaded state by its name.
   * @param {string} name The name of the state (which is the filename or folder name).
   * @returns {Map<string, any> | undefined} The state object or undefined if not found.
   */
  public getState(name: string): Map<string, any> | undefined {
    return this.states.get(name);
  }
}

export default TVTStateMachine;