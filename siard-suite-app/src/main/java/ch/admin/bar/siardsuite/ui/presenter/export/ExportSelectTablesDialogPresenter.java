package ch.admin.bar.siardsuite.ui.presenter.export;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.export.ExportException;
import ch.admin.bar.siard2.api.export.TableExport;
import ch.admin.bar.siardsuite.framework.ServicesFacade;
import ch.admin.bar.siardsuite.framework.dialogs.Dialogs;
import ch.admin.bar.siardsuite.framework.errors.Failure;
import ch.admin.bar.siardsuite.framework.i18n.DisplayableText;
import ch.admin.bar.siardsuite.framework.i18n.keys.I18nKey;
import ch.admin.bar.siardsuite.framework.view.FXMLLoadHelper;
import ch.admin.bar.siardsuite.framework.view.LoadedView;
import ch.admin.bar.siardsuite.service.TableExporterService;
import ch.admin.bar.siardsuite.ui.View;
import ch.admin.bar.siardsuite.util.I18n;
import io.github.palexdev.materialfx.controls.MFXButton;
import javafx.event.ActionEvent;
import javafx.event.EventHandler;
import javafx.fxml.FXML;
import javafx.scene.control.*;
import javafx.scene.control.cell.CheckBoxTreeCell;
import javafx.scene.layout.HBox;
import javafx.scene.text.Text;
import javafx.stage.DirectoryChooser;
import javafx.util.Callback;
import lombok.val;

import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.stream.Collectors;

public class ExportSelectTablesDialogPresenter {

    private static final I18nKey EXPORT_FAILED_TITLE = I18nKey.of("export.failed.title");
    @FXML
    public Label title;

    @FXML
    public MFXButton closeButton;

    @FXML
    public Text text;

    @FXML
    public HBox buttonBox;

    @FXML
    public MFXButton cancelButton;

    @FXML
    public MFXButton saveButton;

    @FXML
    public TreeView tableSelector;

    private Archive archive;

    private Dialogs dialogs;

    public void init(
            final Archive archive,
            final Dialogs dialogs
    ) {
        this.archive = archive;
        this.dialogs = dialogs;

        this.title.textProperty()
                  .bind(I18n.createStringBinding("export.select-tables.dialog.title"));
        this.text.textProperty()
                 .bind(I18n.createStringBinding("export.select-tables.dialog.text"));

        EventHandler<ActionEvent> closeEvent = event -> dialogs.closeDialog();
        this.closeButton.setOnAction(closeEvent);

        this.cancelButton.setOnAction(closeEvent);
        this.cancelButton.textProperty()
                         .bind(I18n.createStringBinding("button.cancel"));

        this.saveButton.setOnAction(this::handleSaveClicked);
        this.saveButton.textProperty()
                       .bind(I18n.createStringBinding("export.choose-location.text"));
        this.tableSelector.setRoot(createTree());
        this.tableSelector.setShowRoot(false);
        tableSelector.setCellFactory((Callback<TreeView<String>, TreeCell<String>>) param -> new CheckBoxTreeCell<>());
    }

    private void handleSaveClicked(ActionEvent actionEvent) {
        final DirectoryChooser directoryChooser = new DirectoryChooser();
        directoryChooser.setTitle(I18n.get("export.choose-location.text"));
        File file = directoryChooser.showDialog(title.getScene()
                                                     .getWindow());
        if (Objects.nonNull(file)) {
            try {
                TableExporterService.builder()
                                    .archive(archive)
                                    .tables(checkedTables())
                                    .exportDir(file)
                                    .build()
                                    .export();
                this.dialogs.open(View.EXPORT_SUCCESS);
            } catch (ExportException e) {
                this.dialogs.open(View.ERROR, Failure.builder()
                                                     .title(DisplayableText.of(EXPORT_FAILED_TITLE))
                                                     .message(DisplayableText.of(e.getMessage()))
                                                     .throwable(Optional.of(e))
                                                     .build());
            }
        }
    }

    /** The checked tables, each by its schema (the parent tree item) and its name. */
    @SuppressWarnings("unchecked")
    private List<TableExport.TableName> checkedTables() {
        List<TableExport.TableName> tables = new ArrayList<>();
        for (TreeItem<String> schemaItem : ((TreeItem<String>) tableSelector.getRoot()).getChildren()) {
            for (TreeItem<String> tableItem : schemaItem.getChildren()) {
                if (((CheckBoxTreeItem<String>) tableItem).isSelected()) {
                    tables.add(new TableExport.TableName(schemaItem.getValue(), tableItem.getValue()));
                }
            }
        }
        return tables;
    }

    private CheckBoxTreeItem<String> createTree() {
        val root = new CheckBoxTreeItem<>("root");
        root.setExpanded(true);

        val items = archive.getSchemas()
                                 .stream()
                                 .map(schema -> {
                                     val schemaItem = new CheckBoxTreeItem<>(schema.getMetaSchema()
                                                                                   .getName());
                                     schemaItem.setExpanded(true);

                                     val tableItems = schema.getTables()
                                                                   .stream()
                                                                   .map(table -> new CheckBoxTreeItem<>(table.getMetaTable()
                                                                                                             .getName()))
                                                                   .collect(Collectors.toList());

                                     schemaItem.getChildren()
                                               .setAll(tableItems);

                                     return schemaItem;
                                 })
                                 .collect(Collectors.toList());
        root.getChildren()
            .setAll(items);

        return root;
    }

    public static LoadedView<ExportSelectTablesDialogPresenter> load(
            final Archive data,
            final ServicesFacade servicesFacade
    ) {
        val loaded = FXMLLoadHelper.<ExportSelectTablesDialogPresenter>load("fxml/export/export-select-tables-dialog.fxml");
        loaded.getController()
              .init(
                      data,
                      servicesFacade.dialogs()
              );

        return loaded;
    }
}


