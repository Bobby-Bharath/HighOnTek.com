package com.highontek.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.highontek.model.entity.ProductCategory;
import com.highontek.repository.ProductCategoryRepository;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class CategorySeedService {

    private final ProductCategoryRepository categoryRepository;
    private final ObjectMapper objectMapper;

    @PostConstruct
    public void ensureDefaultBlueprints() {
        List<CategorySpecDef> defs = List.of(
                // === CORE PC HARDWARE ===
                def("GPU", "Graphics Cards (GPU)", "CORE_COMPONENT",
                        List.of("vram", "boost_clock", "bus_width", "power_connector", "recommended_psu", "outputs", "dimensions"),
                        List.of(box("16-Pin / 8-Pin PCIe Adapter", "CONNECTOR"), box("Anti-Sag Support Bracket", "TOOL_CASING"), box("Port & PCIe Dust Caps", "ACCESSORY"), box("ESD Bag & Foam Insert", "TOOL_CASING"))),
                def("CPU", "Processors (CPU)", "CORE_COMPONENT",
                        List.of("socket", "cores_threads", "base_clock", "boost_clock", "l3_cache", "tdp", "integrated_graphics"),
                        List.of(box("Protective CPU Clamshell Tray", "TOOL_CASING"), box("Stock Cooler (if retail box)", "ACCESSORY"), box("Retail Booklet / Sticker", "DOCUMENTATION"))),
                def("MOTHERBOARD", "Motherboards", "CORE_COMPONENT",
                        List.of("socket", "chipset", "form_factor", "memory_support", "m2_slots", "pcie_slots", "networking_wifi", "vrm_phases"),
                        List.of(box("Wi-Fi / BT External Antenna", "CONNECTOR"), box("SATA 6Gb/s Cables", "CABLE"), box("M.2 Standoffs & Screws", "TOOL_CASING"), box("I/O Shield", "TOOL_CASING"))),
                def("RAM", "Memory Kits (RAM)", "CORE_COMPONENT",
                        List.of("capacity_kit", "memory_type", "speed_mhz", "cas_latency", "voltage", "profile_xmp_expo", "height_mm"),
                        List.of(box("Original Blister / ESD Tray", "TOOL_CASING"))),
                def("STORAGE", "SSDs & Storage (NVMe / SATA)", "CORE_COMPONENT",
                        List.of("capacity", "form_factor", "interface", "sequential_read", "sequential_write", "nand_type", "endurance_tbw", "heatsink"),
                        List.of(box("M.2 Mounting Screw", "TOOL_CASING"), box("Protective Clamshell", "TOOL_CASING"))),
                def("PSU", "Power Supplies (PSU)", "CORE_COMPONENT",
                        List.of("wattage", "efficiency_rating", "modularity", "atx_standard", "pcie_5_12vhpwr", "fan_size", "dimensions"),
                        List.of(box("24-Pin ATX Cable", "CABLE"), box("EPS 8-Pin CPU Cables", "CABLE"), box("PCIe / 12VHPWR GPU Cables", "CABLE"), box("SATA / Molex Cables", "CABLE"), box("AC Mains Power Cord", "CABLE"), box("Cable Storage Pouch & Screws", "TOOL_CASING"))),
                def("CHASSIS", "PC Cases & Towers", "CORE_COMPONENT",
                        List.of("form_factor_support", "max_gpu_length_mm", "max_cooler_height_mm", "radiator_support", "preinstalled_fans", "front_io", "dimensions"),
                        List.of(box("Screw & Standoff Organizer Box", "TOOL_CASING"), box("Vertical GPU Mount / Bracket", "TOOL_CASING"), box("Dust Filters (Top/Front/Bottom)", "ACCESSORY"), box("Zip Ties & Velcro Straps", "ACCESSORY"))),
                def("COOLER", "CPU Coolers (AIO & Air)", "CORE_COMPONENT",
                        List.of("cooler_type", "radiator_heatsink_size", "supported_sockets", "fan_count_size", "tdp_rating", "pump_fan_rpm", "height_mm"),
                        List.of(box("AM5 / AM4 Retention Bracket", "TOOL_CASING"), box("LGA1700 / LGA1851 Backplate", "TOOL_CASING"), box("PWM Splitter & RGB Hub Cable", "CABLE"), box("Thermal Paste Tube", "ACCESSORY"))),
                def("MONITOR", "Monitors & Displays", "CORE_COMPONENT",
                        List.of("screen_size", "resolution", "panel_type", "refresh_rate", "response_time", "brightness_hdr", "adaptive_sync", "ports", "vesa_mount"),
                        List.of(box("DisplayPort 1.4 Cable", "CABLE"), box("HDMI 2.1 Cable", "CABLE"), box("Power Brick & AC Cord", "CABLE"), box("Factory Stand & VESA Screws", "TOOL_CASING"), box("Color Calibration Report", "DOCUMENTATION"))),

                // === DESKTOP PERIPHERALS BLUEPRINTS ===
                def("MOUSE", "Gaming & Pro Mice", "DESKTOP_PERIPHERAL",
                        List.of("sensor", "max_dpi", "polling_rate", "switch_type", "weight_grams", "connectivity", "battery_life", "shape_dimensions"),
                        List.of(box("2.4GHz Wireless Dongle & Extender", "CONNECTOR"), box("Paracord USB-C Charging Cable", "CABLE"), box("Extra PTFE Mouse Skates", "TOOL_CASING"), box("Anti-Slip Grip Tape", "ACCESSORY"))),
                def("KEYBOARD", "Mechanical & HE Keyboards", "DESKTOP_PERIPHERAL",
                        List.of("layout_size", "switch_type", "hot_swappable", "keycap_material", "mounting_style", "connectivity", "polling_rate", "case_material"),
                        List.of(box("Coiled / Braided USB-C Cable", "CABLE"), box("2.4GHz Dongle", "CONNECTOR"), box("Keycap & Switch Puller Tool", "TOOL_CASING"), box("Dust Cover / Extra Switches", "ACCESSORY"))),
                def("HEADSET", "Gaming Headsets & Headphones", "DESKTOP_PERIPHERAL",
                        List.of("driver_size", "impedance", "frequency_response", "microphone_type", "connectivity", "weight_grams", "battery_life", "earpad_material"),
                        List.of(box("Detachable Boom Mic", "ACCESSORY"), box("2.4GHz USB Dongle", "CONNECTOR"), box("3.5mm / USB-C Cable", "CABLE"), box("Hard Travel Case / Pouch", "TOOL_CASING"))),
                def("MICROPHONE", "Studio & Streaming Mics", "DESKTOP_PERIPHERAL",
                        List.of("capsule_type", "polar_pattern", "sample_rate_bit_depth", "frequency_response", "interface_usb_xlr", "headphone_monitoring", "mount_thread"),
                        List.of(box("Desktop Stand / Boom Arm Adapter", "TOOL_CASING"), box("Shock Mount & Pop Filter", "TOOL_CASING"), box("USB-C / XLR Cable", "CABLE"))),
                def("WEBCAM", "Webcams & Capture Cams", "DESKTOP_PERIPHERAL",
                        List.of("max_resolution_fps", "sensor_size", "field_of_view", "autofocus", "hdr_lowlight", "privacy_shutter", "built_in_mics", "connectivity"),
                        List.of(box("USB-C / USB-A Cable", "CABLE"), box("Monitor Clip / Tripod Mount", "TOOL_CASING"), box("Privacy Cover Cap", "TOOL_CASING"))),
                def("SPEAKERS", "Desktop Speakers & Studio Monitors", "DESKTOP_PERIPHERAL",
                        List.of("channel_config", "total_rms_wattage", "woofer_tweeter_size", "frequency_response", "inputs", "bluetooth_version", "dimensions"),
                        List.of(box("Power Adapter & Cord", "CABLE"), box("Speaker Interconnect / RCA / TRS Cable", "CABLE"), box("Remote Control / Isolation Pads", "ACCESSORY"))),
                def("MOUSEPAD", "Mousepads & Desk Mats", "DESKTOP_PERIPHERAL",
                        List.of("dimensions_mm", "thickness_mm", "surface_type", "surface_weave", "base_material", "edge_stitching"),
                        List.of(box("Flat Protective Sleeve / Carry Tube", "TOOL_CASING"))),
                def("USB_HUB_DOCK", "Thunderbolt Docks & USB Hubs", "DESKTOP_PERIPHERAL",
                        List.of("host_interface", "power_delivery_pd", "display_outputs", "usb_a_c_ports", "ethernet_speed", "card_readers", "power_adapter_wattage"),
                        List.of(box("DC Power Brick & AC Cord", "CABLE"), box("Thunderbolt / USB4 Host Cable", "CABLE"))),
                def("UPS", "UPS & Surge Protection", "DESKTOP_PERIPHERAL",
                        List.of("capacity_va_watts", "waveform_type", "backup_outlets", "surge_outlets", "avr_support", "battery_health", "usb_monitoring"),
                        List.of(box("Power Cord", "CABLE"), box("USB Monitoring Cable", "CABLE"))),
                def("AUDIO", "Audiophile DACs, Amps & IEMs", "AUDIO_STUDIO",
                        List.of("dac_chip", "amp_output_power", "supported_formats", "inputs", "outputs", "impedance_support", "dimensions"),
                        List.of(box("Braided Interconnect Cable", "CABLE"), box("3.5mm to 6.35mm Adapter", "CONNECTOR"), box("Protective Carrying Case", "TOOL_CASING"))),
                def("PERIPHERALS", "General Peripherals & Controllers", "DESKTOP_PERIPHERAL",
                        List.of("interface", "connectivity", "compatibility", "polling_rate", "dimensions", "weight"),
                        List.of(box("USB Cable / Dongle", "CONNECTOR"), box("Carrying Case", "TOOL_CASING")))
        );

        for (CategorySpecDef d : defs) {
            if (!categoryRepository.existsById(d.slug())) {
                try {
                    ProductCategory cat = ProductCategory.builder()
                            .slug(d.slug())
                            .label(d.label())
                            .groupName(d.groupName())
                            .specBlueprint(objectMapper.writeValueAsString(d.specs()))
                            .boxBlueprint(objectMapper.writeValueAsString(d.box()))
                            .isSystem(true)
                            .build();
                    categoryRepository.save(cat);
                } catch (Exception e) {
                    log.warn("Failed seeding category {}: {}", d.slug(), e.getMessage());
                }
            }
        }
    }

    private CategorySpecDef def(String slug, String label, String group, List<String> specs, List<Map<String, Object>> box) {
        return new CategorySpecDef(slug, label, group, specs, box);
    }

    private Map<String, Object> box(String name, String category) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", name);
        m.put("category", category);
        return m;
    }

    private record CategorySpecDef(
            String slug,
            String label,
            String groupName,
            List<String> specs,
            List<Map<String, Object>> box
    ) {}
}
