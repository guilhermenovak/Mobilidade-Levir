import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
if(process.platform!=='win32')throw new Error('Este ajuste de build é exclusivo para Windows.');
const physical=fileURLToPath(new URL('../apps/mobile/node_modules',import.meta.url)).replace(/\\/g,'/');
const drive=process.env.MOBILIDADE_SHORT_DRIVE||'M:';
if(!/^[A-Z]:$/i.test(drive))throw new Error('Use uma letra de unidade válida para MOBILIDADE_SHORT_DRIVE.');
const quote=value=>"'"+value.replace(/'/g,"\\'")+"'";
const script=`// Ajuste local de volumes para as tarefas Codegen, sem alterar arquivos nativos.
gradle.projectsEvaluated {
  rootProject.allprojects { project ->
    project.tasks.configureEach { task ->
      if (task.name.startsWith('generateCodegen') && task.hasProperty('nodeWorkingDir')) {
        def taskRoot = task.nodeWorkingDir.get().startsWith(${quote(drive)})
          ? ${quote(drive+'/apps/mobile/node_modules')}
          : ${quote(physical)}
        if (task.hasProperty('codegenDir')) task.codegenDir.set(new File(taskRoot + '/@react-native/codegen'))
        if (task.hasProperty('reactNativeDir')) task.reactNativeDir.set(new File(taskRoot + '/react-native'))
      }
    }
  }
}
`;
mkdirSync(new URL('../.gradle-cache/',import.meta.url),{recursive:true});
writeFileSync(new URL('../.gradle-cache/normalize-codegen.init.gradle',import.meta.url),script,'utf8');
console.log('Gerado: .gradle-cache/normalize-codegen.init.gradle');
