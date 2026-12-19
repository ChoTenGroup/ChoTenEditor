; Keep native navigation, upgrade and accessibility behavior.
!define MUI_WELCOMEPAGE_TITLE "ChoTenEditor"
!define MUI_WELCOMEPAGE_TEXT "$(Intro)"
!define MUI_FINISHPAGE_TEXT "$(Ready)"
!define MUI_HEADERIMAGE_RIGHT

!macro CopyFor lang intro scope ready
  LangString Intro ${lang} "${intro}$\r$\n$\r$\n${scope}"
  LangString Ready ${lang} "${ready}"
!macroend

!insertmacro CopyFor 1033 "Edit Minecraft plugin configurations visually and preview items as you work." "Setup installs ChoTenEditor for your Windows account only. Choose the installation folder on the next page." "ChoTenEditor is ready. Open a project folder to start editing."
!insertmacro CopyFor 2052 "可视化编辑 Minecraft 插件配置，实时预览物品效果。" "仅为当前 Windows 用户安装 ChoTenEditor。下一步可选择安装目录。" "ChoTenEditor 已安装完成。启动后，打开项目文件夹即可开始编辑。"
!insertmacro CopyFor 1028 "以視覺化方式編輯 Minecraft 外掛設定，即時預覽物品效果。" "僅為目前的 Windows 使用者安裝 ChoTenEditor。下一步可選擇安裝資料夾。" "ChoTenEditor 已安裝完成。啟動後，開啟專案資料夾即可開始編輯。"
!insertmacro CopyFor 1031 "Bearbeiten Sie Minecraft-Plugin-Konfigurationen im visuellen Editor und sehen Sie Ihre Änderungen an Gegenständen direkt in der Vorschau." "ChoTenEditor wird nur für Ihr Windows-Konto installiert. Wählen Sie im nächsten Schritt den Zielordner." "ChoTenEditor ist installiert. Öffnen Sie einen Projektordner, um mit der Bearbeitung zu beginnen."
!insertmacro CopyFor 1036 "Modifiez la configuration de vos plugins Minecraft dans un éditeur visuel et prévisualisez vos objets en temps réel." "ChoTenEditor sera installé uniquement pour votre compte Windows. Choisissez le dossier d’installation à l’étape suivante." "ChoTenEditor est installé. Ouvrez un dossier de projet pour commencer."
!insertmacro CopyFor 1034 "Edita la configuración de tus plugins de Minecraft de forma visual y previsualiza los objetos en tiempo real." "ChoTenEditor se instalará solo para tu cuenta de Windows. Elige la carpeta de instalación en el siguiente paso." "ChoTenEditor está instalado. Abre una carpeta de proyecto para empezar a editar."
!insertmacro CopyFor 1042 "시각적 편집기로 Minecraft 플러그인 설정을 편집하고 아이템을 실시간으로 미리 볼 수 있습니다." "현재 Windows 계정에만 ChoTenEditor를 설치합니다. 다음 단계에서 설치 폴더를 선택하세요." "ChoTenEditor 설치가 완료되었습니다. 프로젝트 폴더를 열어 편집을 시작하세요."
!insertmacro CopyFor 1049 "Редактируйте настройки плагинов Minecraft в визуальном редакторе и сразу просматривайте изменения предметов." "ChoTenEditor будет установлен только для вашей учётной записи Windows. На следующем шаге выберите папку установки." "ChoTenEditor установлен. Откройте папку проекта, чтобы начать работу."
