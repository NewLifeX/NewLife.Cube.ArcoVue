using System.ComponentModel;
using NewLife.Configuration;
using XCode.Configuration;

namespace NewLife.Cube;

/// <summary>ArcoVue skin settings</summary>
/// <remarks>Source text is English; translations live in Locales/*.yml and are resolved per request language.</remarks>
[DisplayName("ArcoVue skin settings")]
[Description("ArcoVue skin specific settings, stored in the parameter dictionary")]
[Config("ArcoVue")]
public class ArcoVueSetting : Config<ArcoVueSetting>
{
    /// <summary>Point to the parameter dictionary table</summary>
    static ArcoVueSetting() => Provider = new DbConfigProvider { UserId = 0, Category = "ArcoVue" };

    /// <summary>Default theme. light - light mode; dark - dark mode; system - follow the browser preference</summary>
    [Description("Default theme. light - light mode; dark - dark mode; system - follow the browser preference")]
    [Category("Appearance")]
    public String DefaultTheme { get; set; } = "system";
}
