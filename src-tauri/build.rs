fn main() {
    // Register custom commands so tauri-build autogenerates their ACL
    // permissions (`allow-vault-dir`, `allow-set-secret`, `allow-get-secret`,
    // `allow-delete-secret`, `allow-list-system-fonts`, `allow-update-install-kind`), which `capabilities/default.json` grants
    // explicitly.
    let attributes =
        tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&[
            "allow_vault_dir",
            "prepare_clone_dest",
            "finish_clone",
            "discard_clone",
            "set_secret",
            "get_secret",
            "delete_secret",
            "secret_backend",
            "list_system_fonts",
            "update_install_kind",
        ]));

    tauri_build::try_build(attributes).expect("failed to run tauri-build");
}
